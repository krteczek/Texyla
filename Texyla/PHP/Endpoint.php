<?php

declare(strict_types=1);

namespace Texyla;

use stdClass;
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

    /**
     * @param array<string, mixed>|null $serverConfig Serverový strop ve
     *        stejném tvaru jako konfigurace instance. Null znamená
     *        "použij výchozí strop z Texyla/config/texyla-security.json";
     *        prázdné pole znamená "žádný strop".
     */
    public function __construct(
        private readonly RequestBodyReader $input = new PhpInputStream(),
        private readonly ResponseEmitter $output = new PhpResponseEmitter(),
        private readonly ?array $serverConfig = null,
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

            // Text z bílých znaků nemá co renderovat – konfiguraci
            // nemá smysl validovat ani stropovat.
            if (trim($request->text) === '') {
                $this->emitSuccess('', $messages);
                return;
            }

            $html = $this->renderWithMessages(
                $request->text,
                $this->constrainConfig($request->texyConfig, $messages),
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

        return $this->renderWithMessages(
            $text,
            $texyConfig,
            $messages,
        );
    }

    /**
     * Aplikuje serverový strop na klientskou konfiguraci.
     *
     * Strop může jen zúžit, nikdy rozšířit. Co omezil, ohlásí jako
     * varování, aby klient věděl, že náhled neodpovídá jeho požadavku.
     *
     * @param array<string, mixed> $texyConfig
     * @param array{
     *     error: list<array{code: string, message: string}>,
     *     warning: list<array{code: string, message: string}>
     * } $messages
     *
     * @return array<string, mixed>
     */
    private function constrainConfig(
        array $texyConfig,
        array &$messages,
    ): array {
        $serverConfig = $this->serverConfig ?? Config::loadServerConfig();

        if ($serverConfig === []) {
            return $texyConfig;
        }

        $constrained = Config::constrain(
            $texyConfig,
            $serverConfig,
        );

        $messages['error'] = array_merge(
            $messages['error'],
            $constrained['messages']['error'],
        );
        $messages['warning'] = array_merge(
            $messages['warning'],
            $constrained['messages']['warning'],
        );

        return $constrained['config'];
    }

    /**
     * Vyrenderuje text a předá zprávy o konfiguraci volajícímu.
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
        if ($text === '') {
            return '';
        }

        $texy = new Texy();

        $applyMessages = Config::apply($texy, $texyConfig);

        // Zprávy se sčítají – nesmí přepsat varování serverového stropu.
        $messages['error'] = array_merge(
            $messages['error'],
            $applyMessages['error'],
        );
        $messages['warning'] = array_merge(
            $messages['warning'],
            $applyMessages['warning'],
        );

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
            $data = json_decode(
                $raw,
                flags: JSON_THROW_ON_ERROR,
            );
        } catch (\JsonException $e) {
            throw new EndpointException(
                'INVALID_JSON',
                'Invalid JSON.',
            );
        }

        if (!$data instanceof stdClass) {
            throw new EndpointException(
                'INVALID_REQUEST',
                'Request must be a JSON object.',
            );
        }

        $version = $data->version ?? null;

        if ($version !== self::CONTRACT_VERSION) {
            throw new EndpointException(
                'UNSUPPORTED_VERSION',
                'Unsupported contract version.',
            );
        }

        if (!property_exists($data, 'text')) {
            $text = '';
        } elseif (is_string($data->text)) {
            $text = $data->text;
        } else {
            throw new EndpointException(
                'INVALID_REQUEST',
                'Field "text" must be a string.',
            );
        }

        $texyConfigRaw = $data->texyConfig ?? null;

        if (!$texyConfigRaw instanceof stdClass) {
            throw new EndpointException(
                'INVALID_REQUEST',
                'Field "texyConfig" must be an object.',
            );
        }

        return new EndpointRequest(
            $text,
            $this->convertJsonObjectToArray($texyConfigRaw),
        );
    }

/**
 * Převede JSON objekt na asociativní pole.
 *
 * Vnořené objekty se převedou také.
 * JSON pole zůstávají PHP poli.
 *
 * @return array<string, mixed>
 */
private function convertJsonObjectToArray(stdClass $object): array
{
    /** @var array<string, mixed> $result */
    $result = get_object_vars($object);

    foreach ($result as $key => $value) {
        $result[$key] = $this->convertJsonValue($value);
    }

    return $result;
}

    private function convertJsonValue(mixed $value): mixed
    {
        if ($value instanceof stdClass) {
            return $this->convertJsonObjectToArray($value);
        }

        if (is_array($value)) {
            foreach ($value as $key => $item) {
                $value[$key] = $this->convertJsonValue($item);
            }
        }

        return $value;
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

        $this->output->emit(
            $status,
            ['Content-Type' => 'application/json; charset=utf-8'],
            $json,
        );
    }
}
