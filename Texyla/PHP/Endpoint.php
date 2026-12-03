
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
        try {
            $this->validateSecurityConfiguration();

            $raw = $this->input->read();

            if (strlen($raw) > TEXYLA_MAX_REQUEST_SIZE) {
                $this->emitError(
                    413,
                    'REQUEST_TOO_LARGE',
                    'Request body exceeds the allowed size.',
                );
                return;
            }

            $request = $this->parseRequest($raw);

            if ($this->getCharacterLength($request->text) > TEXYLA_MAX_INPUT_LENGTH) {
                $this->emitError(
                    413,
                    'INPUT_TOO_LARGE',
                    'Input text exceeds the allowed length.',
                );
                return;
            }

            $html = $this->render($request->text, $request->texyConfig);

            $this->emitSuccess($html);
        } catch (EndpointException $e) {
            $this->emitError(400, $e->errorCode, $e->getMessage());
        } catch (\Throwable $e) {
            $this->logError($e);

            $this->emitError(
                500,
                'INTERNAL_ERROR',
                'An internal error occurred.',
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
        $texy = new Texy();

        try {
            Config::apply($texy, $texyConfig);
        } catch (\InvalidArgumentException $e) {
            throw new EndpointException('INVALID_CONFIG', $e->getMessage());
        }

        try {
            return $texy->toHtml($text);
        } catch (\Texy\InvalidInputException $e) {
            throw new EndpointException('TEXY_INVALID_INPUT', $e->getMessage());
        } catch (\Texy\Exception $e) {
            throw new EndpointException('TEXY_ERROR', $e->getMessage());
        }
    }

    private function validateSecurityConfiguration(): void
    {
        if (!defined('TEXYLA_MAX_REQUEST_SIZE')) {
            throw new \RuntimeException(
                'Missing TEXYLA_MAX_REQUEST_SIZE configuration.'
            );
        }

        if (
            !is_int(TEXYLA_MAX_REQUEST_SIZE)
            || TEXYLA_MAX_REQUEST_SIZE < 1
            || TEXYLA_MAX_REQUEST_SIZE >= PHP_INT_MAX
        ) {
            throw new \RuntimeException(
                'Invalid TEXYLA_MAX_REQUEST_SIZE configuration.'
            );
        }

        if (!defined('TEXYLA_MAX_INPUT_LENGTH')) {
            throw new \RuntimeException(
                'Missing TEXYLA_MAX_INPUT_LENGTH configuration.'
            );
        }

        if (
            !is_int(TEXYLA_MAX_INPUT_LENGTH)
            || TEXYLA_MAX_INPUT_LENGTH < 1
        ) {
            throw new \RuntimeException(
                'Invalid TEXYLA_MAX_INPUT_LENGTH configuration.'
            );
        }

        if (!defined('TEXYLA_LOG_ERRORS')) {
            throw new \RuntimeException(
                'Missing TEXYLA_LOG_ERRORS configuration.'
            );
        }

        if (!is_bool(TEXYLA_LOG_ERRORS)) {
            throw new \RuntimeException(
                'Invalid TEXYLA_LOG_ERRORS configuration.'
            );
        }
    }

    private function getCharacterLength(string $text): int
    {
        $length = preg_match_all('/./us', $text);

        if ($length === false) {
            throw new \RuntimeException(
                'Unable to determine input text length.'
            );
        }

        return $length;
    }

    private function logError(\Throwable $error): void
    {
        if (defined('TEXYLA_LOG_ERRORS') && TEXYLA_LOG_ERRORS === true) {
            error_log(
                '[TEXYLA][ERROR] '
                . $error::class
                . ': '
                . $error->getMessage()
            );
        }
    }

    private function parseRequest(string $raw): EndpointRequest
    {
        if ($raw === '') {
            throw new EndpointException('INVALID_REQUEST', 'Empty request body.');
        }

        try {
            $data = json_decode($raw, true, flags: JSON_THROW_ON_ERROR);
        } catch (\JsonException $e) {
            throw new EndpointException('INVALID_JSON', 'Invalid JSON.');
        }

        if (!is_array($data)) {
            throw new EndpointException('INVALID_REQUEST', 'Request must be a JSON object.');
        }

        $version = $data['version'] ?? null;

        if ($version !== self::CONTRACT_VERSION) {
            throw new EndpointException(
                'UNSUPPORTED_VERSION',
                'Unsupported contract version.',
            );
        }

        $text = $data['text'] ?? '';

        if (!is_string($text)) {
            throw new EndpointException('INVALID_REQUEST', 'Field "text" must be a string.');
        }

        $texyConfigRaw = $data['texyConfig'] ?? null;

        if (!is_array($texyConfigRaw)) {
            throw new EndpointException('INVALID_REQUEST', 'Field "texyConfig" must be an object.');
        }

        /** @var array<string, mixed> $texyConfigRaw */
        return new EndpointRequest($text, $texyConfigRaw);
    }

    // Varování z Config::extract() se týkají inicializace editoru,
    // nikoliv samotného renderování.
    private function emitSuccess(string $html): void
    {
        $this->emit(200, [
            'version' => self::CONTRACT_VERSION,
            'success' => true,
            'html' => $html,
            'errors' => [],
            'warnings' => [],
        ]);
    }

    private function emitError(int $status, string $code, string $message): void
    {
        $this->emit($status, [
            'version' => self::CONTRACT_VERSION,
            'success' => false,
            'html' => null,
            'errors' => [
                ['code' => $code, 'message' => $message],
            ],
            'warnings' => [],
        ]);
    }

    /**
     * @param array<string, mixed> $data
     */
    private function emit(int $status, array $data): void
    {
        $json = json_encode(
            $data,
            JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE,
        );

        $this->output->emit(
            $status,
            ['Content-Type' => 'application/json; charset=utf-8'],
            $json,
        );
    }
}
