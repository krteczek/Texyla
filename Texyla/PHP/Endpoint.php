<?php

declare(strict_types=1);

namespace Texyla;

use Texy\Texy;
use Texyla\Http\PhpInputStream;
use Texyla\Http\PhpRequestContext;
use Texyla\Http\PhpResponseEmitter;
use Texyla\Http\RequestBodyReader;
use Texyla\Http\RequestContext;
use Texyla\Http\ResponseEmitter;

if (!defined('TEXYLA_ENTRY')) {
    http_response_code(403);
    exit;
}

final class Endpoint
{
    private const CONTRACT_VERSION = 1;

    /**
     * @param array<string, mixed>|null $serverConfig
     */
    public function __construct(
        private readonly RequestBodyReader $input = new PhpInputStream(),
        private readonly ResponseEmitter $output = new PhpResponseEmitter(),
        private readonly RequestContext $context = new PhpRequestContext(),
        private ?array $serverConfig = null,
    ) {
    }

    public function handle(): void
    {
        $securityConfig = null;

        /** @var array{
         *     error: list<array{code: string, message: string}>,
         *     warning: list<array{code: string, message: string}>
         * } $messages
         */
        $messages = [
            'error' => [],
            'warning' => [],
        ];

        try {
            $securityConfig = SecurityConfiguration::fromConstants();

            // Načíst defaultní server config, pokud není zadán.
            if ($this->serverConfig === null) {
                $this->serverConfig = Config::loadServerConfig();
            }

            // 1. Kontrola metody.
            if ($this->context->getMethod() !== 'POST') {
                $this->emitError(
                    405,
                    'METHOD_NOT_ALLOWED',
                    'Only POST is allowed.',
                    $messages,
                );
                return;
            }

            // 2. Kontrola Content-Type.
            $contentTypes = Config::loadEndpointContentType();
            if ($this->context->getContentType() !== $contentTypes['request']) {
                $this->emitError(
                    415,
                    'UNSUPPORTED_MEDIA_TYPE',
                    sprintf('Content-Type must be "%s".', $contentTypes['request']),
                    $messages,
                );
                return;
            }

            $raw = $this->input->read();

            if (strlen($raw) > $securityConfig->getMaxRequestSize()) {
                $this->emitError(
                    413,
                    'REQUEST_TOO_LARGE',
                    'Request body exceeds the allowed size.',
                    $messages,
                );
                return;
            }

            $request = $this->parseRequest($raw);

            if (
                $this->getCharacterLength($request->text)
                > $securityConfig->getMaxInputLength()
            ) {
                $this->emitError(
                    413,
                    'INPUT_TOO_LARGE',
                    'Input text exceeds the allowed length.',
                    $messages,
                );
                return;
            }

            $html = $this->renderWithMessages(
                $request->text,
                $request->texyConfig,
                $messages,
            );

            $this->emitSuccess($html, $messages);
        } catch (EndpointException $e) {
            if ($e->hasInternalMessage()) {
                $this->logInternalMessage($e, $securityConfig);
            }

            $this->emitError(
                400,
                $e->errorCode,
                $e->getMessage(),
                $messages,
            );
        } catch (\Throwable $e) {
            $this->logError($e, $securityConfig);

            $this->emitError(
                500,
                'INTERNAL_ERROR',
                'An internal error occurred.',
                $messages,
            );
        }
    }

    /**
     * Vyrenderuje text přes Texy 4 s danou konfigurací.
     *
     * @param array<string, mixed> $texyConfig
     */
    public function render(string $text, array $texyConfig): string
    {
        $messages = [
            'error' => [],
            'warning' => [],
        ];

        return $this->renderWithMessages($text, $texyConfig, $messages);
    }

    /**
     * @param array<string, mixed> $texyConfig
     * @param array{
     *     error: list<array{code: string, message: string}>,
     *     warning: list<array{code: string, message: string}>
     * } $messages
     */
    private function renderWithMessages(
        string $text,
        array $texyConfig,
        array &$messages,
    ): string {
        // Prázdný text (i jen bílé znaky) — vrátíme prázdné HTML bez spuštění Texy.
        if (trim($text) === '') {
            return '';
        }

        $texy = new Texy();

        // Serverový strop.
        if ($this->serverConfig !== null && $this->serverConfig !== []) {
            $constrained = Config::constrain($texyConfig, $this->serverConfig);
            $texyConfig = $constrained['config'];
            $messages = $constrained['messages'];
        }

        $applied = Config::apply($texy, $texyConfig);

        foreach ($applied['error'] as $error) {
            $messages['error'][] = $error;
        }
        foreach ($applied['warning'] as $warning) {
            $messages['warning'][] = $warning;
        }

        try {
            return $texy->toHtml($text);
        } catch (\Texy\InvalidInputException $e) {
            throw new EndpointException(
                'TEXY_INVALID_INPUT',
                'Invalid input text.',
                $e->getMessage(),
            );
        } catch (\Texy\Exception $e) {
            throw new EndpointException(
                'TEXY_ERROR',
                'Text processing failed.',
                $e->getMessage(),
            );
        }
    }

    private function getCharacterLength(string $text): int
    {
        $length = preg_match_all('/./us', $text);

        if ($length === false) {
            throw new \RuntimeException(
                'Unable to determine input text length.',
            );
        }

        return $length;
    }

    private function logError(
        \Throwable $error,
        ?SecurityConfiguration $securityConfig,
    ): void {
        if ($securityConfig !== null && !$securityConfig->shouldLogErrors()) {
            return;
        }

        error_log(
            '[TEXYLA][ERROR] '
            . $error::class
            . ': '
            . $error->getMessage(),
        );
    }

    private function logInternalMessage(
        EndpointException $e,
        ?SecurityConfiguration $securityConfig,
    ): void {
        if ($securityConfig !== null && !$securityConfig->shouldLogErrors()) {
            return;
        }

        error_log(
            '[TEXYLA][ERROR] '
            . $e->errorCode
            . ' (internal): '
            . $e->getInternalMessage(),
        );
    }

    private function parseRequest(string $raw): EndpointRequest
    {
        if ($raw === '') {
            throw new EndpointException(
                'INVALID_REQUEST',
                'Empty request body.',
            );
        }

        try {
            $data = json_decode($raw, true, flags: JSON_THROW_ON_ERROR);
        } catch (\JsonException $e) {
            throw new EndpointException('INVALID_JSON', 'Invalid JSON.');
        }

        if (!is_array($data) || array_is_list($data)) {
            throw new EndpointException(
                'INVALID_REQUEST',
                'Request must be a JSON object.',
            );
        }

        $version = $data['version'] ?? null;

        if ($version !== self::CONTRACT_VERSION) {
            throw new EndpointException(
                'UNSUPPORTED_VERSION',
                'Unsupported contract version.',
            );
        }

        if (!array_key_exists('text', $data)) {
            $text = '';
        } elseif (is_string($data['text'])) {
            $text = $data['text'];
        } else {
            throw new EndpointException(
                'INVALID_REQUEST',
                'Field "text" must be a string.',
            );
        }

        $texyConfigRaw = $data['texyConfig'] ?? null;

        if (!is_array($texyConfigRaw)) {
            throw new EndpointException(
                'INVALID_REQUEST',
                'Field "texyConfig" must be an object.',
            );
        }

        /** @var array<string, mixed> $texyConfigRaw */
        return new EndpointRequest($text, $texyConfigRaw);
    }

    /**
     * @param array{
     *     error: list<array{code: string, message: string}>,
     *     warning: list<array{code: string, message: string}>
     * } $messages
     */
    private function emitSuccess(string $html, array $messages): void
    {
        $status = $messages['error'] === [] ? 200 : 422;

        $this->emit($status, [
            'version' => self::CONTRACT_VERSION,
            'success' => true,
            'html' => $html,
            'messages' => $messages,
        ]);
    }

    /**
     * @param array{
     *     error: list<array{code: string, message: string}>,
     *     warning: list<array{code: string, message: string}>
     * } $messages
     */
    private function emitError(
        int $status,
        string $code,
        string $message,
        array $messages,
    ): void {
        $messages['error'][] = [
            'code' => $code,
            'message' => $message,
        ];

        $this->emit($status, [
            'version' => self::CONTRACT_VERSION,
            'success' => false,
            'html' => null,
            'messages' => $messages,
        ]);
    }

    /**
     * @param array<string, mixed> $data
     */
    private function emit(int $status, array $data): void
    {
        $json = json_encode(
            $data,
            JSON_THROW_ON_ERROR
                | JSON_UNESCAPED_SLASHES
                | JSON_UNESCAPED_UNICODE,
        );

        $contentTypes = Config::loadEndpointContentType();

        $this->output->emit(
            $status,
            [
                'Content-Type' => $contentTypes['response'],
                'X-Content-Type-Options' => 'nosniff',
                'Cache-Control' => 'no-store',
            ],
            $json,
        );
    }
}