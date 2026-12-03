<?php

declare(strict_types=1);

namespace Texyla;

use Texy\Texy;
use Texyla\Http\PhpInputStream;
use Texyla\Http\PhpResponseEmitter;
use Texyla\Http\RequestBodyReader;
use Texyla\Http\ResponseEmitter;

if (!defined('TEXYLA_ENTRY')) {
    http_response_code(403);
    exit;
}

final class Endpoint
{
    private const CONTRACT_VERSION = 1;

    public function __construct(
        private readonly RequestBodyReader $input = new PhpInputStream(),
        private readonly ResponseEmitter $output = new PhpResponseEmitter(),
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
            // Pokud výjimka nese interní detail, zalogujeme ho.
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
     * Zprávy o konfiguraci nejsou součástí návratové hodnoty.
     * Pro HTTP endpoint se používá renderWithMessages().
     *
     * @param array<string, mixed> $texyConfig
     */
    public function render(string $text, array $texyConfig): string
    {
        $messages = [
            'error' => [],
            'warning' => [],
        ];

        return $this->renderWithMessages(
            $text,
            $texyConfig,
            $messages,
        );
    }

    /**
     * Vyrenderuje text a předá zprávy o konfiguraci volajícímu.
     *
     * Prázdný text vrací prázdné HTML bez spuštění Texy.
     *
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
        // Prázdný text — vrátíme prázdné HTML bez spuštění Texy.
        if ($text === '') {
            return '';
        }

        $texy = new Texy();

        $messages = Config::apply($texy, $texyConfig);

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
        // Pokud securityConfig není k dispozici (např. selhalo
        // SecurityConfiguration::fromConstants()), logujeme vždy.
        // Jinak respektujeme shouldLogErrors().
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

    /**
     * Zaloguje interní detail EndpointException (pokud je k dispozici).
     */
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
            $data = json_decode(
                $raw,
                true,
                flags: JSON_THROW_ON_ERROR,
            );
        } catch (\JsonException $e) {
            throw new EndpointException(
                'INVALID_JSON',
                'Invalid JSON.',
            );
        }

        if (!is_array($data)) {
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

        // Chybějící "text" je prázdný řetězec,
        // explicitní null je chyba (musí být string).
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
     * Úspěšné renderování může obsahovat konfigurační chyby.
     *
     * HTTP 422 znamená, že některé konfigurační položky nebyly použity.
     * HTML je přesto k dispozici a success zůstává true.
     *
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
     * Chybová odpověď zachová již nashromážděné zprávy.
     *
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

        $this->output->emit(
            $status,
            ['Content-Type' => 'application/json; charset=utf-8'],
            $json,
        );
    }
}