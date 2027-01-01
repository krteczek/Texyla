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

final class Endpoint
{
    private const CONTRACT_VERSION = 2;

    /**
     * Structural ceiling on the rendered HTML, in bytes. The request
     * body is capped (TEXYLA_MAX_REQUEST_SIZE, 80 KiB in the generated
     * endpoint), but configuration strings Texy repeats into the output
     * can still amplify it many times over; without an output ceiling
     * one request at the body cap could produce tens of MiB of HTML
     * and the memory to build and encode it. 4 MiB is 50x the default
     * body cap — generous for any real preview — and the length limits
     * on the repeated strings (TexyConfigRules) bound the peak memory
     * spent before this check can refuse the result.
     *
     * The body cap itself is a memory limit, not just a size limit:
     * Texy processing dense markup costs roughly 1 MB of peak memory
     * per 1 KB of input (measured: 80 KiB of list/table markup peaks
     * around 90 MiB, 160 KiB exhausts a 128M memory_limit), and this
     * ceiling is only checked after rendering. The generated endpoint
     * therefore defaults TEXYLA_MAX_REQUEST_SIZE to 80 KiB; a host
     * raising it must raise memory_limit roughly in proportion
     * (about 1 MB per extra KB, plus the host application's own use).
     */
    public const MAX_OUTPUT_BYTES = 4 * 1024 * 1024;

    /**
     * Ceiling on messages of each kind (error, warning) in one
     * response. A hostile configuration can otherwise produce tens of
     * thousands of identical validation messages and turn a request
     * at the body cap into a multi-MB response. Identical messages
     * are deduplicated first; anything past the ceiling is dropped
     * and replaced by one MESSAGES_TRUNCATED entry.
     */
    private const MAX_MESSAGES = 100;

    /**
     * @param array<string, mixed>|null $serverConfig Server cap; null = load
     *     from texyla-security.json.
     * @param array<string, string>|null $emoticons Emoticon map; null = load
     *     from texyla-emoticons.json.
     */
    public function __construct(
        private readonly RequestBodyReader $input = new PhpInputStream(),
        private readonly ResponseEmitter $output = new PhpResponseEmitter(),
        private readonly RequestContext $context = new PhpRequestContext(),
        private ?array $serverConfig = null,
        private ?array $emoticons = null,
    ) {
    }

    public function handle(): void
    {
        $securityConfig = null;

        /** @var array{
         *     error: list<array{code: string, message: string, params?: array<string, int|string>}>,
         *     warning: list<array{code: string, message: string, params?: array<string, int|string>}>
         * } $messages
         */
        $messages = [
            'error' => [],
            'warning' => [],
        ];

        try {
            $securityConfig = SecurityConfiguration::fromConstants();

            // 1. Method check.
            if ($this->context->getMethod() !== 'POST') {
                $this->emitError(405, 'METHOD_NOT_ALLOWED', 'Only POST is allowed.', $messages);
                return;
            }

            // 2. Content-Type check.
            $contentTypes = Config::loadEndpointContentType();
            if ($this->context->getContentType() !== $contentTypes['request']) {
                $this->emitError(415, 'UNSUPPORTED_MEDIA_TYPE', sprintf('Content-Type must be "%s".', $contentTypes['request']), $messages);
                return;
            }

            // 3. Reading the input (bounded).
            $raw = $this->input->read($securityConfig->getMaxRequestSize());

            if (strlen($raw) > $securityConfig->getMaxRequestSize()) {
                $this->emitError(413, 'REQUEST_TOO_LARGE', 'Request body exceeds the allowed size.', $messages);
                return;
            }

            // 4. Parsing the request. There is no separate text length limit:
            // step 3 guards the size of the whole body.
            $request = $this->parseRequest($raw);

            // 5. Rendering (with an explicit serverConfig).
            $html = $this->renderWithMessages(
                $request->text,
                $request->texyConfig,
                $this->getServerConfig(),
                $this->getEmoticons(),
                $messages,
            );

            $this->emitSuccess($html, $messages);
        } catch (EndpointException $e) {
            if ($e->hasInternalMessage()) {
                $this->logInternalMessage($e, $securityConfig);
            }

            // OUTPUT_TOO_LARGE is a size-limit refusal like
            // REQUEST_TOO_LARGE, so it shares HTTP 413; the other
            // endpoint exceptions are malformed requests (400).
            $status = $e->errorCode === 'OUTPUT_TOO_LARGE' ? 413 : 400;
            $this->emitError($status, $e->errorCode, $e->getMessage(), $messages, $e->params);
        } catch (\Throwable $e) {
            $this->logError($e, $securityConfig);

            $this->emitError(500, 'INTERNAL_ERROR', 'An internal error occurred.', $messages);
        }
    }

    /**
     * Renders text through Texy 4 with the given configuration.
     *
     * @param array<string, mixed> $texyConfig
     * @param array<string, mixed>|null $serverConfig
     * @param array<string, string>|null $emoticons
     */
    public function render(
        string $text,
        array $texyConfig,
        ?array $serverConfig = null,
        ?array $emoticons = null,
    ): string {
        $messages = ['error' => [], 'warning' => []];
        return $this->renderWithMessages(
            $text,
            $texyConfig,
            $serverConfig ?? $this->getServerConfig(),
            $emoticons ?? $this->getEmoticons(),
            $messages,
        );
    }

    /**
     * @param array<string, mixed> $texyConfig
     * @param array<string, mixed>|null $serverConfig
     * @param array<string, string> $emoticons
     * @param array{
     *     error: list<array{code: string, message: string, params?: array<string, int|string>}>,
     *     warning: list<array{code: string, message: string, params?: array<string, int|string>}>
     * } $messages
     */
    private function renderWithMessages(
        string $text,
        array $texyConfig,
        ?array $serverConfig,
        array $emoticons,
        array &$messages,
    ): string {
        if (trim($text) === '') {
            return '';
        }

        $texy = new Texy();

        // The cap is always applied. An empty cap [] means no cap for
        // allowedSyntax/config/htmlPolicy, but urlPolicy still gets the
        // shipped default schemes: a missing urlPolicy section must not
        // leave a public endpoint without a scheme ceiling.
        if ($serverConfig !== null) {
            $constrained = Config::constrain($texyConfig, $serverConfig);
            $texyConfig = $constrained['config'];
            $messages = $constrained['messages'];
        }

        $applied = Config::apply($texy, $texyConfig);

        // The emoticon map is server-side, not client-side: it is set only
        // after the client configuration is applied, and the client cannot
        // change it.
        $texy->config->emoticons = $emoticons;

        foreach ($applied['error'] as $error) {
            $messages['error'][] = $error;
        }
        foreach ($applied['warning'] as $warning) {
            $messages['warning'][] = $warning;
        }

        try {
            $html = $texy->toHtml($text);
        } catch (\Texy\InvalidInputException $e) {
            throw new EndpointException('TEXY_INVALID_INPUT', 'Invalid input text.', $e->getMessage());
        } catch (\Texy\Exception $e) {
            throw new EndpointException('TEXY_ERROR', 'Text processing failed.', $e->getMessage());
        }

        if (strlen($html) > self::MAX_OUTPUT_BYTES) {
            throw new EndpointException(
                'OUTPUT_TOO_LARGE',
                'Rendered output exceeds the allowed size.',
                params: ['max' => self::MAX_OUTPUT_BYTES],
            );
        }

        return $html;
    }

    private function logError(\Throwable $error, ?SecurityConfiguration $securityConfig): void
    {
        if ($securityConfig !== null && !$securityConfig->shouldLogErrors()) {
            return;
        }
        error_log('[TEXYLA][ERROR] ' . $error::class . ': ' . $error->getMessage());
    }

    private function logInternalMessage(EndpointException $e, ?SecurityConfiguration $securityConfig): void
    {
        if ($securityConfig !== null && !$securityConfig->shouldLogErrors()) {
            return;
        }
        error_log('[TEXYLA][ERROR] ' . $e->errorCode . ' (internal): ' . $e->getInternalMessage());
    }

    private function parseRequest(string $raw): EndpointRequest
    {
        if ($raw === '') {
            throw new EndpointException('INVALID_REQUEST', 'Empty request body.', params: ['reason' => 'empty_body']);
        }

        try {
            // Without associative decoding: a JSON array must not merge with
            // an object ("[]" is not "{}"); the contract requires an object.
            $decoded = json_decode($raw, false, flags: JSON_THROW_ON_ERROR);
        } catch (\JsonException $e) {
            throw new EndpointException('INVALID_JSON', 'Invalid JSON.');
        }

        if (!$decoded instanceof \stdClass) {
            throw new EndpointException('INVALID_REQUEST', 'Request must be a JSON object.', params: ['reason' => 'not_object']);
        }

        $data = get_object_vars($decoded);

        $version = $data['version'] ?? null;
        if ($version !== self::CONTRACT_VERSION) {
            throw new EndpointException('UNSUPPORTED_VERSION', 'Unsupported contract version.');
        }

        if (!array_key_exists('text', $data)) {
            $text = '';
        } elseif (is_string($data['text'])) {
            $text = $data['text'];
        } else {
            throw new EndpointException('INVALID_REQUEST', 'Field "text" must be a string.', params: ['reason' => 'text_not_string']);
        }

        $texyConfigRaw = $data['texyConfig'] ?? null;
        if (!$texyConfigRaw instanceof \stdClass) {
            throw new EndpointException('INVALID_REQUEST', 'Field "texyConfig" must be an object.', params: ['reason' => 'texy_config_not_object']);
        }

        // The root is an object by definition ("texyConfig": {} is an empty
        // configuration); nested objects keep their object/list identity
        // for structural validation.
        /** @var array<string, mixed> $texyConfig */
        $texyConfig = ConfigLoader::objectToArray(get_object_vars($texyConfigRaw));

        return new EndpointRequest($text, $texyConfig);
    }

    /**
     * @param array{
     *     error: list<array{code: string, message: string, params?: array<string, int|string>}>,
     *     warning: list<array{code: string, message: string, params?: array<string, int|string>}>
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
     *     error: list<array{code: string, message: string, params?: array<string, int|string>}>,
     *     warning: list<array{code: string, message: string, params?: array<string, int|string>}>
     * } $messages
     * @param array<string, int|string> $params
     */
    private function emitError(int $status, string $code, string $message, array $messages, array $params = []): void
    {
        $entry = ['code' => $code, 'message' => $message];

        if ($params !== []) {
            $entry['params'] = $params;
        }

        $messages['error'][] = $entry;
        $this->emit($status, [
            'version' => self::CONTRACT_VERSION,
            'success' => false,
            'html' => null,
            'messages' => $messages,
        ]);
    }

    /**
     * Deduplicates identical messages and caps the list at
     * MAX_MESSAGES entries, appending one MESSAGES_TRUNCATED entry
     * (with the dropped count) when anything was dropped.
     *
     * @param list<array{code: string, message: string, params?: array<string, int|string>}> $messages
     * @return list<array{code: string, message: string, params?: array<string, int|string>}>
     */
    private static function capMessages(array $messages): array
    {
        $seen = [];
        $unique = [];

        foreach ($messages as $message) {
            $key = json_encode($message, JSON_THROW_ON_ERROR);

            if (!isset($seen[$key])) {
                $seen[$key] = true;
                $unique[] = $message;
            }
        }

        $dropped = count($messages) - count($unique);

        if (count($unique) > self::MAX_MESSAGES) {
            $dropped += count($unique) - self::MAX_MESSAGES;
            $unique = array_slice($unique, 0, self::MAX_MESSAGES);
        }

        if ($dropped > 0) {
            $unique[] = [
                'code' => 'MESSAGES_TRUNCATED',
                'message' => 'Further identical or excess messages were omitted.',
                'params' => ['omitted' => $dropped],
            ];
        }

        return $unique;
    }

    /**
     * @param array{
     *     version: int,
     *     success: bool,
     *     html: string|null,
     *     messages: array{
     *         error: list<array{code: string, message: string, params?: array<string, int|string>}>,
     *         warning: list<array{code: string, message: string, params?: array<string, int|string>}>
     *     }
     * } $data
     */
    private function emit(int $status, array $data): void
    {
        $data['messages'] = [
            'error' => self::capMessages($data['messages']['error']),
            'warning' => self::capMessages($data['messages']['warning']),
        ];

        $json = json_encode($data, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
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


    /**
     * @return array<string, mixed>
     */
    private function getServerConfig(): array
    {
        if ($this->serverConfig === null) {
            $this->serverConfig = Config::loadServerConfig();
        }
        return $this->serverConfig;
    }

    /**
     * @return array<string, string>
     */
    private function getEmoticons(): array
    {
        if ($this->emoticons === null) {
            $this->emoticons = Config::loadEmoticons();
        }
        return $this->emoticons;
    }

}
