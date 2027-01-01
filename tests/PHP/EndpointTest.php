<?php

declare(strict_types=1);

namespace Texyla\Tests;

use PHPUnit\Framework\TestCase;
use Texyla\Endpoint;
use Texyla\Tests\Http\CapturingResponseEmitter;
use Texyla\Tests\Http\FixedRequestContext;
use Texyla\Tests\Http\StringRequestBodyReader;

final class EndpointTest extends TestCase
{
    /**
     * @param array<string, mixed> $request
     * @param array<string, mixed>|null $serverConfig
     */
    private function runEndpoint(
        array $request,
        string $method = 'POST',
        string $contentType = 'application/json; charset=utf-8',
        ?array $serverConfig = null,
    ): CapturingResponseEmitter {
        $json = json_encode($request, JSON_THROW_ON_ERROR);
        $output = new CapturingResponseEmitter();
        $endpoint = new Endpoint(
            new StringRequestBodyReader($json),
            $output,
            new FixedRequestContext($method, $contentType),
            $serverConfig,
        );
        $endpoint->handle();

        return $output;
    }

    /**
     * @param array<string, mixed>|null $serverConfig
     */
    private function runEndpointWithRawBody(
        string $body,
        ?array $serverConfig = null,
    ): CapturingResponseEmitter {
        $output = new CapturingResponseEmitter();
        $endpoint = new Endpoint(
            new StringRequestBodyReader($body),
            $output,
            new FixedRequestContext(),
            $serverConfig,
        );
        $endpoint->handle();

        return $output;
    }

    /**
     * @return array<string, mixed>
     */
    private function decodeResponse(CapturingResponseEmitter $output): array
    {
        self::assertNotNull($output->body);

        $decoded = json_decode(
            $output->body,
            true,
            flags: JSON_THROW_ON_ERROR,
        );

        self::assertIsArray($decoded);

        /** @var array<string, mixed> $decoded */
        return $decoded;
    }

    /**
     * @param array<string, mixed> $response
     */
    private function assertErrorCode(
        array $response,
        string $expectedCode,
    ): void {
        self::assertFalse($response['success']);
        self::assertNull($response['html']);

        self::assertIsArray($response['messages']);
        self::assertIsArray($response['messages']['error']);
        self::assertIsArray($response['messages']['warning']);

        self::assertArrayHasKey(0, $response['messages']['error']);
        self::assertIsArray($response['messages']['error'][0]);
        self::assertArrayHasKey('code', $response['messages']['error'][0]);
        self::assertArrayHasKey('message', $response['messages']['error'][0]);

        self::assertSame(
            $expectedCode,
            $response['messages']['error'][0]['code'],
        );
    }

    /**
     * Verifies a successful response and returns it with a concrete type.
     *
     * @param array<string, mixed> $response
     *
     * @return array{
     *     success: true,
     *     html: string,
     *     messages: array{
     *         error: list<array{code: string, message: string}>,
     *         warning: list<array{code: string, message: string}>
     *     }
     * }
     */
    private function assertSuccessfulResponse(array $response): array
    {
        self::assertTrue($response['success']);
        self::assertIsString($response['html']);

        self::assertIsArray($response['messages']);
        self::assertIsArray($response['messages']['error']);
        self::assertIsArray($response['messages']['warning']);

        /**
         * @var array{
         *     success: true,
         *     html: string,
         *     messages: array{
         *         error: list<array{code: string, message: string}>,
         *         warning: list<array{code: string, message: string}>
         *     }
         * } $response
         */
        return $response;
    }

    public function testSuccessWithEmptyText(): void
    {
        $output = $this->runEndpoint([
            'version' => 2,
            'text' => '',
            'texyConfig' => (object) [],
        ]);

        self::assertSame(200, $output->statusCode);

        $response = $this->assertSuccessfulResponse(
            $this->decodeResponse($output),
        );

        self::assertSame('', $response['html']);

        self::assertSame(
            [
                'error' => [],
                'warning' => [],
            ],
            $response['messages'],
        );
    }

    public function testSuccessWithHeading(): void
    {
        $output = $this->runEndpoint([
            'version' => 2,
            'text' => "Nadpis\n======",
            'texyConfig' => (object) [
                'allowedSyntax' => ['heading/underlined'],
            ],
        ]);

        self::assertSame(200, $output->statusCode);

        $response = $this->assertSuccessfulResponse(
            $this->decodeResponse($output),
        );

        self::assertStringContainsString('<h1>', $response['html']);
        self::assertStringContainsString('Nadpis', $response['html']);
    }

    public function testHeadingBlockedByDefault(): void
    {
        $output = $this->runEndpoint([
            'version' => 2,
            'text' => "Nadpis\n======",
            'texyConfig' => (object) [],
        ]);

        $response = $this->assertSuccessfulResponse(
            $this->decodeResponse($output),
        );

        self::assertStringNotContainsString('<h1>', $response['html']);
    }

    public function testInvalidJson(): void
    {
        $output = $this->runEndpointWithRawBody('{not json');

        self::assertSame(400, $output->statusCode);

        $response = $this->decodeResponse($output);

        $this->assertErrorCode($response, 'INVALID_JSON');
    }

    public function testRootJsonArrayIsRejected(): void
    {
        $output = $this->runEndpointWithRawBody('[]');

        self::assertSame(400, $output->statusCode);

        $response = $this->decodeResponse($output);

        $this->assertErrorCode($response, 'INVALID_REQUEST');
    }

    public function testEmptyTexyConfigIsAccepted(): void
    {
        $output = $this->runEndpoint([
            'version' => 2,
            'text' => 'Testovací text',
            'texyConfig' => (object) [],
        ]);

        self::assertSame(200, $output->statusCode);

        $response = $this->assertSuccessfulResponse(
            $this->decodeResponse($output),
        );

        self::assertStringContainsString(
            'Testovací text',
            $response['html'],
        );
    }

    public function testTexyConfigAsJsonArrayIsRejected(): void
    {
        // The contract requires an object; "[]" is not "{}".
        $output = $this->runEndpointWithRawBody(
            '{"version":2,"text":"x","texyConfig":[]}',
        );

        self::assertSame(400, $output->statusCode);
        $this->assertErrorCode(
            $this->decodeResponse($output),
            'INVALID_REQUEST',
        );
    }

    public function testTexyConfigAsJsonListIsRejected(): void
    {
        $output = $this->runEndpointWithRawBody(
            '{"version":2,"text":"x","texyConfig":["phrase/strong"]}',
        );

        self::assertSame(400, $output->statusCode);
        $this->assertErrorCode(
            $this->decodeResponse($output),
            'INVALID_REQUEST',
        );
    }

    public function testEmptyBody(): void
    {
        $output = $this->runEndpointWithRawBody('');

        self::assertSame(400, $output->statusCode);

        $response = $this->decodeResponse($output);

        $this->assertErrorCode($response, 'INVALID_REQUEST');
    }

    public function testUnsupportedVersion(): void
    {
        $output = $this->runEndpoint([
            'version' => 999,
            'text' => '',
            'texyConfig' => (object) [],
        ]);

        self::assertSame(400, $output->statusCode);

        $response = $this->decodeResponse($output);

        $this->assertErrorCode($response, 'UNSUPPORTED_VERSION');
    }

    public function testMissingTextIsAcceptedAsEmptyString(): void
    {
        $output = $this->runEndpoint([
            'version' => 2,
            'texyConfig' => (object) [],
        ]);

        self::assertSame(200, $output->statusCode);

        $response = $this->assertSuccessfulResponse(
            $this->decodeResponse($output),
        );

        self::assertSame('', $response['html']);
    }

    public function testMissingTexyConfig(): void
    {
        $output = $this->runEndpoint([
            'version' => 2,
            'text' => '',
        ]);

        self::assertSame(400, $output->statusCode);

        $response = $this->decodeResponse($output);

        $this->assertErrorCode($response, 'INVALID_REQUEST');
    }

    public function testInvalidAllowedSyntaxStructureReturns422(): void
    {
        $output = $this->runEndpoint([
            'version' => 2,
            'text' => 'Testovací text',
            'texyConfig' => (object) [
                'allowedSyntax' => 'heading',
            ],
        ]);

        self::assertSame(422, $output->statusCode);

        $response = $this->assertSuccessfulResponse(
            $this->decodeResponse($output),
        );

        self::assertStringContainsString(
            'Testovací text',
            $response['html'],
        );

        self::assertNotEmpty($response['messages']['error']);
        self::assertSame(
            'INVALID_ALLOWED_SYNTAX',
            $response['messages']['error'][0]['code'],
        );
    }

    public function testAllowedSyntaxEmptyObjectIsRejectedLikeInJs(): void
    {
        // {} is not []: an empty object must not pass as an empty list.
        $output = $this->runEndpointWithRawBody(
            '{"version":2,"text":"Test","texyConfig":{"allowedSyntax":{}}}',
            [],
        );

        self::assertSame(422, $output->statusCode);
        $response = $this->decodeResponse($output);
        $messages = $response['messages'] ?? null;
        self::assertIsArray($messages);
        $errors = $messages['error'] ?? null;
        self::assertIsArray($errors);
        $first = $errors[0] ?? null;
        self::assertIsArray($first);
        self::assertSame('INVALID_ALLOWED_SYNTAX', $first['code'] ?? null);
    }

    public function testEmptyObjectsAreAcceptedWhereMapIsExpected(): void
    {
        $output = $this->runEndpointWithRawBody(
            '{"version":2,"text":"Test","texyConfig":{"config":{},"htmlPolicy":{"allowedTags":{}},"urlPolicy":{},"htmlOutput":{}}}',
            [],
        );

        self::assertSame(200, $output->statusCode);
        $response = $this->decodeResponse($output);
        $messages = $response['messages'] ?? null;
        self::assertIsArray($messages);
        self::assertSame([], $messages['error'] ?? null);
    }

    public function testAllowedClassesEmptyObjectIsRejected(): void
    {
        $output = $this->runEndpointWithRawBody(
            '{"version":2,"text":"Test","texyConfig":{"htmlPolicy":{"allowedClasses":{}}}}',
            [],
        );

        self::assertSame(422, $output->statusCode);
    }

    public function testNumericKeyObjectIsNotAcceptedAsList(): void
    {
        // {"0": …} is an object, not a list – PHP must not accept it where
        // JavaScript rejects it.
        foreach ([
            '{"htmlPolicy":{"allowedClasses":{"0":"notice"}}}',
            '{"htmlPolicy":{"allowedStyles":{"0":"color"}}}',
            '{"htmlPolicy":{"allowedTags":{"a":{"0":"href"}}}}',
            '{"allowedSyntax":{"0":"heading/underlined"}}',
            '{"htmlOutput":{"preserveSpaces":{"0":"pre"}}}',
        ] as $texyConfig) {
            $output = $this->runEndpointWithRawBody(
                '{"version":2,"text":"Test","texyConfig":' . $texyConfig . '}',
                [],
            );

            self::assertSame(422, $output->statusCode, $texyConfig);
        }
    }

    public function testNumericKeyObjectIsAcceptedWhereMapIsExpected(): void
    {
        // At a map position, a numeric key is a valid map key, just as
        // in JavaScript.
        $output = $this->runEndpointWithRawBody(
            '{"version":2,"text":"Test","texyConfig":{"htmlOutput":{"horizontalRuleClasses":{"0":"x"}}}}',
            [],
        );

        self::assertSame(200, $output->statusCode);
        $response = $this->decodeResponse($output);
        $messages = $response['messages'] ?? null;
        self::assertIsArray($messages);
        self::assertSame([], $messages['error'] ?? null);
    }

    public function testEmptyListMainBlockIsRejected(): void
    {
        // The main block is an object; an empty array [] is not an object and JS
        // rejects it, so PHP must reject it too.
        foreach (['config', 'htmlPolicy', 'urlPolicy', 'htmlOutput'] as $block) {
            $output = $this->runEndpointWithRawBody(
                '{"version":2,"text":"Test","texyConfig":{"' . $block . '":[]}}',
                [],
            );

            self::assertSame(422, $output->statusCode, $block);
        }
    }

    public function testClientEmoticonsAreIgnoredWithWarning(): void
    {
        // The emoticon map is server-side (texyla-emoticons.json); the client
        // cannot send it via config; the key is unknown like the others.
        $output = $this->runEndpointWithRawBody(
            '{"version":2,"text":"Ahoj :-)","texyConfig":{"allowedSyntax":["blocks","emoticon"],'
            . '"config":{"emoticons":{":-)":"★"}}}}',
            [],
        );

        self::assertSame(200, $output->statusCode);
        $response = $this->assertSuccessfulResponse(
            $this->decodeResponse($output),
        );
        self::assertSame([], $response['messages']['error']);
        self::assertCount(1, $response['messages']['warning']);
        self::assertSame(
            'UNKNOWN_TEXY_CONFIG_OPTION',
            $response['messages']['warning'][0]['code'],
        );
        // The server (shipped native) map applies, not the client's star.
        self::assertStringContainsString('🙂', $response['html']);
        self::assertStringNotContainsString('★', $response['html']);
    }

    public function testRenderUsesInjectedEmoticons(): void
    {
        $endpoint = new Endpoint(serverConfig: [], emoticons: [':-)' => '★', '08' => '●']);

        $html = $endpoint->render(
            'Ahoj :-) a 08',
            ['allowedSyntax' => ['blocks', 'emoticon']],
            [],
        );

        self::assertStringContainsString('★', $html);
        self::assertStringContainsString('●', $html);
    }

    public function testRenderEmoticonsParameterOverridesConstructor(): void
    {
        $endpoint = new Endpoint(serverConfig: [], emoticons: [':-)' => '★']);

        $html = $endpoint->render(
            'Ahoj :-)',
            ['allowedSyntax' => ['blocks', 'emoticon']],
            [],
            [],
        );

        // An empty map means no emoticons.
        self::assertStringContainsString(':-)', $html);
        self::assertStringNotContainsString('★', $html);
    }

    public function testRenderDefaultsToBundledEmoticonMap(): void
    {
        $endpoint = new Endpoint(serverConfig: []);

        $html = $endpoint->render(
            'Ahoj :-)',
            ['allowedSyntax' => ['blocks', 'emoticon']],
            [],
        );

        self::assertStringContainsString('🙂', $html);
    }

    public function testUnknownConfigOptionProducesWarning(): void
    {
        $output = $this->runEndpoint([
            'version' => 2,
            'text' => 'Testovací text',
            'texyConfig' => (object) [
                'unknownOption' => true,
            ],
        ]);

        self::assertSame(200, $output->statusCode);

        $response = $this->assertSuccessfulResponse(
            $this->decodeResponse($output),
        );

        self::assertStringContainsString(
            'Testovací text',
            $response['html'],
        );

        self::assertSame([], $response['messages']['error']);
        self::assertCount(1, $response['messages']['warning']);

        self::assertSame(
            'UNKNOWN_CONFIG_OPTION',
            $response['messages']['warning'][0]['code'],
        );
    }

    public function testMultipleWarningsArePreserved(): void
    {
        $output = $this->runEndpoint([
            'version' => 2,
            'text' => 'Testovací text',
            'texyConfig' => (object) [
                'unknownOption' => true,
                'config' => (object) [
                    'unknownConfigOption' => true,
                ],
            ],
        ]);

        self::assertSame(200, $output->statusCode);

        $response = $this->assertSuccessfulResponse(
            $this->decodeResponse($output),
        );

        self::assertSame([], $response['messages']['error']);
        self::assertCount(2, $response['messages']['warning']);

        self::assertSame(
            'UNKNOWN_CONFIG_OPTION',
            $response['messages']['warning'][0]['code'],
        );

        self::assertSame(
            'UNKNOWN_TEXY_CONFIG_OPTION',
            $response['messages']['warning'][1]['code'],
        );
    }

    public function testRequestBodyExceedingLimitReturns413(): void
    {
        $body = str_repeat('x', TEXYLA_MAX_REQUEST_SIZE + 1);

        $output = $this->runEndpointWithRawBody($body);

        self::assertSame(413, $output->statusCode);

        $response = $this->decodeResponse($output);

        $this->assertErrorCode($response, 'REQUEST_TOO_LARGE');
    }

    /**
     * Request amplifying the output through the largest allowed
     * linkBaseUrl (512 B) repeated in front of many short relative
     * links. $links links produce roughly $links * 530 B of HTML.
     *
     * @return array<string, mixed>
     */
    private function amplifyingRequest(int $links): array
    {
        return [
            'version' => 2,
            'text' => str_repeat('"a":[x] ', $links),
            'texyConfig' => (object) [
                'allowedSyntax' => ['phrase/span', 'phrase/link', 'link/url'],
                'urlPolicy' => (object) ['linkSchemes' => [], 'imageSchemes' => []],
                'htmlOutput' => (object) [
                    'linkBaseUrl' => '/' . str_repeat('a', 511),
                ],
            ],
        ];
    }

    public function testOutputExceedingLimitReturns413(): void
    {
        // ~8000 links fit the 80 KiB body cap (JSON-escaped quotes
        // make each link 10 B in the body) but render to roughly
        // 4.2 MiB of HTML, over the 4 MiB output ceiling: the response
        // is the structured limit error, not the huge HTML.
        $output = $this->runEndpoint($this->amplifyingRequest(8000), serverConfig: []);

        self::assertSame(413, $output->statusCode);
        $this->assertErrorCode($this->decodeResponse($output), 'OUTPUT_TOO_LARGE');
        self::assertLessThan(81920, strlen((string) $output->body));
    }

    public function testOutputJustUnderLimitIsAccepted(): void
    {
        // ~7000 links render to roughly 3.7 MiB, under the ceiling.
        $output = $this->runEndpoint($this->amplifyingRequest(7000), serverConfig: []);

        self::assertSame(200, $output->statusCode);
        $response = $this->assertSuccessfulResponse($this->decodeResponse($output));
        self::assertLessThanOrEqual(Endpoint::MAX_OUTPUT_BYTES, strlen($response['html']));
        self::assertGreaterThan(3 * 1024 * 1024, strlen($response['html']));
    }

    public function testIdenticalMessagesAreDeduplicated(): void
    {
        // Tens of thousands of identical invalid allowedSyntax items
        // must not turn the response into megabytes of repeated
        // errors: identical messages collapse into one. Deduplication
        // alone is not truncation, so no MESSAGES_TRUNCATED summary
        // is appended.
        $output = $this->runEndpoint([
            'version' => 2,
            'text' => 'x',
            'texyConfig' => (object) [
                'allowedSyntax' => array_fill(0, 30000, 0),
            ],
        ]);

        self::assertLessThan(81920, strlen((string) $output->body));
        $response = $this->decodeResponse($output);
        self::assertIsArray($response['messages']);
        self::assertIsArray($response['messages']['error']);
        $errors = $response['messages']['error'];
        self::assertCount(1, $errors);
        $codes = array_column($errors, 'code');
        self::assertNotContains('MESSAGES_TRUNCATED', $codes);
    }

    public function testSingleDuplicateMessageIsNotTruncation(): void
    {
        // Two identical warnings collapse into one, without a
        // MESSAGES_TRUNCATED summary claiming anything was omitted
        // past the ceiling.
        $output = $this->runEndpoint([
            'version' => 2,
            'text' => 'x',
            'texyConfig' => (object) [
                'allowedSyntax' => ['aa', 'aa'],
            ],
        ]);

        $response = $this->decodeResponse($output);
        self::assertIsArray($response['messages']);
        self::assertIsArray($response['messages']['warning']);
        $warnings = $response['messages']['warning'];
        self::assertCount(1, $warnings);
        $codes = array_column($warnings, 'code');
        self::assertNotContains('MESSAGES_TRUNCATED', $codes);
    }

    public function testMessagesPastCeilingAreTruncated(): void
    {
        // More than 100 unique warnings: the first 100 are sent and
        // the rest is replaced by one MESSAGES_TRUNCATED summary
        // carrying the omitted count.
        $syntaxes = [];

        for ($i = 0; $i < 150; $i++) {
            $syntaxes[] = 'unknown-' . $i;
        }

        $output = $this->runEndpoint([
            'version' => 2,
            'text' => 'x',
            'texyConfig' => (object) [
                'allowedSyntax' => $syntaxes,
            ],
        ]);

        $response = $this->decodeResponse($output);
        self::assertIsArray($response['messages']);
        self::assertIsArray($response['messages']['warning']);
        $warnings = $response['messages']['warning'];
        self::assertCount(101, $warnings);
        $last = $warnings[100];
        self::assertIsArray($last);
        self::assertSame('MESSAGES_TRUNCATED', $last['code']);
        self::assertIsArray($last['params']);
        self::assertSame(50, $last['params']['omitted']);
    }

    public function testDenseMarkupAtBodyLimitFits128MbMemory(): void
    {
        // Texy processing dense markup costs roughly 1 MB of peak
        // memory per 1 KB of input; the generated endpoint's default
        // body cap must keep a worst-case request inside the common
        // 128M memory_limit. The fixture reads the cap from the
        // endpoint stub and sends a real Endpoint request filled
        // with dense table markup, so raising the stub default is
        // caught here. Runs in a subprocess so the limit is real;
        // PHP_BINARY is the same interpreter on Windows and Linux.
        $this->runMemoryProbe('tables');
    }

    public function testCombinedAmplificationAtBodyLimitFits128MbMemory(): void
    {
        // The output ceiling is only checked after rendering, so it
        // cannot bound the peak spent building amplified HTML. This
        // probe fills the body cap with dense rows repeating a link,
        // an image, a quote pair and an emoticon, with every repeated
        // configuration string at its length limit (base URLs 512 B,
        // classes 128 B, quotes 64 B). Measured peak is around
        // 51 MiB, well inside 128M; if a limit grows, this fails
        // instead of the endpoint dying on a real host.
        $this->runMemoryProbe('combined');
    }

    private function runMemoryProbe(string $mode): void
    {
        $script = __DIR__ . '/fixtures/memory-endpoint.php';
        $process = proc_open(
            [PHP_BINARY, '-d', 'memory_limit=128M', $script, $mode],
            [1 => ['pipe', 'w'], 2 => ['pipe', 'w']],
            $pipes,
        );
        self::assertIsResource($process);
        $stdout = stream_get_contents($pipes[1]);
        $stderr = stream_get_contents($pipes[2]);
        fclose($pipes[1]);
        fclose($pipes[2]);
        $exitCode = proc_close($process);

        self::assertSame(0, $exitCode, (string) $stderr);
        self::assertStringContainsString('OK ' . $mode, (string) $stdout);
    }

    public function testLongTextWithinBodyLimitIsAccepted(): void
    {
        // There has been no separate text-length limit since contract V2; only
        // the request-body ceiling decides.
        $output = $this->runEndpoint([
            'version' => 2,
            'text' => str_repeat('a', 70000),
            'texyConfig' => (object) [],
        ]);

        self::assertSame(200, $output->statusCode);
        $this->assertSuccessfulResponse($this->decodeResponse($output));
    }

    public function testVersionOneIsRejected(): void
    {
        $output = $this->runEndpoint([
            'version' => 1,
            'text' => 'x',
            'texyConfig' => (object) [],
        ]);

        self::assertSame(400, $output->statusCode);
        $this->assertErrorCode(
            $this->decodeResponse($output),
            'UNSUPPORTED_VERSION',
        );
    }

    public function testRenderMethodUsesSameConfig(): void
    {
        $endpoint = new Endpoint(
            new StringRequestBodyReader(''),
            new CapturingResponseEmitter(),
        );

        $html = $endpoint->render("Nadpis\n======", [
            'allowedSyntax' => ['heading/underlined'],
        ]);

        self::assertStringContainsString('<h1>', $html);
        self::assertStringContainsString('Nadpis', $html);
    }


    public function testEmptyTextSkipsConfigValidation(): void
    {
        $output = $this->runEndpoint([
            'version' => 2,
            'text' => '',
            'texyConfig' => (object) [
                'allowedSyntax' => 'invalid',
            ],
        ]);

        self::assertSame(200, $output->statusCode);

        $response = $this->assertSuccessfulResponse(
            $this->decodeResponse($output),
        );

        self::assertSame('', $response['html']);
        self::assertSame(
            [
                'error' => [],
                'warning' => [],
            ],
            $response['messages'],
        );
    }

    public function testWhitespaceOnlyTextSkipsConfigValidation(): void
    {
        $output = $this->runEndpoint([
            'version' => 2,
            'text' => "   \n\t \r\n ",
            'texyConfig' => (object) [
                'allowedSyntax' => 'invalid',
            ],
        ]);

        self::assertSame(200, $output->statusCode);

        $response = $this->assertSuccessfulResponse(
            $this->decodeResponse($output),
        );

        self::assertSame('', $response['html']);
        self::assertSame(
            [
                'error' => [],
                'warning' => [],
            ],
            $response['messages'],
        );
    }

    public function testServerConfigRestrictsSyntax(): void
    {
        $output = $this->runEndpoint(
            request: [
                'version' => 2,
                'text' => '**tucne**',
                'texyConfig' => (object) [
                    'allowedSyntax' => ['phrase/strong', 'phrase/em'],
                ],
            ],
            serverConfig: ['allowedSyntax' => ['phrase/em']],
        );

        self::assertSame(200, $output->statusCode);

        $response = $this->assertSuccessfulResponse(
            $this->decodeResponse($output),
        );

        self::assertStringNotContainsString('<strong>', $response['html']);

        $codes = array_map(
            static fn (array $message): string => $message['code'],
            $response['messages']['warning'],
        );

        self::assertContains('SERVER_RESTRICTED_SYNTAX', $codes);
    }

    /**
     * Integration flow of a localized message, PHP half: for the fixture, the
     * endpoint returns exactly the message the JS half of the test displays.
     */
    public function testLocalizedMessageFlowFixture(): void
    {
        $fixture = json_decode(
            (string) file_get_contents(
                dirname(__DIR__) . '/fixtures/localized-message-flow.json',
            ),
            true,
            flags: JSON_THROW_ON_ERROR,
        );
        self::assertIsArray($fixture);
        self::assertIsArray($fixture['request']);
        self::assertIsArray($fixture['serverConfig']);

        /** @var array<string, mixed> $request */
        $request = $fixture['request'];
        self::assertIsArray($request['texyConfig']);
        $request['texyConfig'] = (object) $request['texyConfig'];

        /** @var array<string, mixed> $serverConfig */
        $serverConfig = $fixture['serverConfig'];

        $output = $this->runEndpoint(
            request: $request,
            serverConfig: $serverConfig,
        );

        self::assertSame(200, $output->statusCode);

        $response = $this->assertSuccessfulResponse(
            $this->decodeResponse($output),
        );

        self::assertContains(
            $fixture['expectedMessage'],
            $response['messages']['warning'],
        );
    }

    public function testServerConfigDoesNotWidenSyntax(): void
    {
        $output = $this->runEndpoint(
            request: [
                'version' => 2,
                'text' => '//kurziva//',
                'texyConfig' => (object) [
                    'allowedSyntax' => ['phrase/em'],
                ],
            ],
            serverConfig: ['allowedSyntax' => ['phrase/strong', 'phrase/em']],
        );

        self::assertSame(200, $output->statusCode);

        $response = $this->assertSuccessfulResponse(
            $this->decodeResponse($output),
        );

        self::assertStringContainsString('<em>', $response['html']);
        self::assertSame([], $response['messages']['warning']);
    }

    public function testServerConfigRestrictsHtmlPolicy(): void
    {
        $output = $this->runEndpoint(
            request: [
                'version' => 2,
                'text' => '<script>alert(1)</script>',
                'texyConfig' => (object) [
                    'allowedSyntax' => ['html/tag'],
                    'htmlPolicy' => (object) [
                        'allowedTags' => true,
                    ],
                ],
            ],
            serverConfig: [
                'htmlPolicy' => [
                    'allowedTags' => ['strong' => []],
                ],
            ],
        );

        self::assertSame(200, $output->statusCode);

        $response = $this->assertSuccessfulResponse(
            $this->decodeResponse($output),
        );

        self::assertStringNotContainsString('<script>', $response['html']);

        $codes = array_map(
            static fn (array $message): string => $message['code'],
            $response['messages']['warning'],
        );

        self::assertContains('SERVER_RESTRICTED_HTML_POLICY', $codes);
    }

    public function testServerConfigForcesTexyOption(): void
    {
        $output = $this->runEndpoint(
            request: [
                'version' => 2,
                'text' => 'text',
                'texyConfig' => (object) [
                    'config' => (object) ['typography' => false],
                ],
            ],
            serverConfig: ['config' => ['typography' => true]],
        );

        self::assertSame(200, $output->statusCode);

        $response = $this->assertSuccessfulResponse(
            $this->decodeResponse($output),
        );

        $codes = array_map(
            static fn (array $message): string => $message['code'],
            $response['messages']['warning'],
        );

        self::assertContains('SERVER_FORCED_CONFIG', $codes);
    }

    public function testInvalidServerConfigReturnsInternalError(): void
    {
        $output = $this->runEndpoint(
            request: [
                'version' => 2,
                'text' => 'text',
                'texyConfig' => (object) [],
            ],
            serverConfig: ['allowedSyntax' => ['neznama/syntaxe']],
        );
        self::assertSame(500, $output->statusCode);

        $this->assertErrorCode(
            $this->decodeResponse($output),
            'INTERNAL_ERROR',
        );
    }

    public function testDefaultServerConfigRestrictsRawHtml(): void
    {
        $output = $this->runEndpoint([
            'version' => 2,
            'text' => '<script>alert(1)</script>',
            'texyConfig' => (object) [
                'allowedSyntax' => ['html/tag'],
                'htmlPolicy' => (object) [
                    'allowedTags' => true,
                ],
            ],
        ]);

        self::assertSame(200, $output->statusCode);

        $response = $this->assertSuccessfulResponse(
            $this->decodeResponse($output),
        );

        self::assertStringNotContainsString('<script>', $response['html']);

        $codes = array_map(
            static fn (array $message): string => $message['code'],
            $response['messages']['warning'],
        );

        self::assertContains('SERVER_RESTRICTED_SYNTAX', $codes);
    }

    public function testExplicitEmptyServerConfigDisablesDefault(): void
    {
        $output = $this->runEndpoint(
            request: [
                'version' => 2,
                'text' => '<script>alert(1)</script>',
                'texyConfig' => (object) [
                    'allowedSyntax' => ['html/tag'],
                    'htmlPolicy' => (object) [
                        'allowedTags' => true,
                    ],
                ],
            ],
            serverConfig: [],  // explicitly without a ceiling
        );
        self::assertSame(200, $output->statusCode);

        $response = $this->assertSuccessfulResponse(
            $this->decodeResponse($output),
        );

        $codes = array_map(
            static fn (array $message): string => $message['code'],
            $response['messages']['warning'],
        );

        self::assertNotContains('SERVER_RESTRICTED_SYNTAX', $codes);
    }

    public function testRejectsGetMethod(): void
    {
        $output = $this->runEndpoint(
            ['version' => 2, 'text' => '', 'texyConfig' => (object) []],
            'GET',
        );

        self::assertSame(405, $output->statusCode);
        $response = $this->decodeResponse($output);
        $this->assertErrorCode($response, 'METHOD_NOT_ALLOWED');
    }

    public function testRejectsWrongContentType(): void
    {
        $output = $this->runEndpoint(
            ['version' => 2, 'text' => '', 'texyConfig' => (object) []],
            'POST',
            'application/json',
        );

        self::assertSame(415, $output->statusCode);
        $response = $this->decodeResponse($output);
        $this->assertErrorCode($response, 'UNSUPPORTED_MEDIA_TYPE');
    }

    public function testRejectsTextPlainContentType(): void
    {
        $output = $this->runEndpoint(
            ['version' => 2, 'text' => '', 'texyConfig' => (object) []],
            'POST',
            'text/plain',
        );

        self::assertSame(415, $output->statusCode);
    }

    public function testAcceptsExactJsonContentType(): void
    {
        $output = $this->runEndpoint(
            ['version' => 2, 'text' => '', 'texyConfig' => (object) []],
            'POST',
            'application/json; charset=utf-8',
        );

        self::assertSame(200, $output->statusCode);
    }

    public function testResponseHeaders(): void
    {
        $output = $this->runEndpoint(
            ['version' => 2, 'text' => '', 'texyConfig' => (object) []],
        );

        self::assertSame(200, $output->statusCode);
        self::assertSame(
            'application/json; charset=utf-8',
            $output->headers['Content-Type'] ?? null,
        );
        self::assertSame(
            'nosniff',
            $output->headers['X-Content-Type-Options'] ?? null,
        );
        self::assertSame(
            'no-store',
            $output->headers['Cache-Control'] ?? null,
        );
    }


    public function testServerConfigRestrictsAllowedTags(): void
    {
        $output = $this->runEndpoint(
            request: [
                'version' => 2,
                'text' => '<script>alert(1)</script>',
                'texyConfig' => (object) [
                    'allowedSyntax' => ['html/tag'],
                    'htmlPolicy' => (object) [
                        'allowedTags' => true,
                    ],
                ],
            ],
            serverConfig: [
                'htmlPolicy' => [
                    'allowedTags' => false,
                ],
            ],
        );

        self::assertSame(200, $output->statusCode);

        $response = $this->assertSuccessfulResponse(
            $this->decodeResponse($output),
        );

        self::assertStringNotContainsString('<script>', $response['html']);

        $codes = array_map(
            static fn (array $message): string => $message['code'],
            $response['messages']['warning'],
        );

        self::assertContains('SERVER_RESTRICTED_HTML_POLICY', $codes);
    }

    /**
     * @return array<string, array{string, string}>
     */
    public static function invalidRequestReasonProvider(): array
    {
        return [
            'prázdné tělo' => ['', 'empty_body'],
            'pole místo objektu' => ['[]', 'not_object'],
            'text není řetězec' => [
                '{"version":2,"text":5,"texyConfig":{}}',
                'text_not_string',
            ],
            'chybí texyConfig' => [
                '{"version":2,"text":""}',
                'texy_config_not_object',
            ],
        ];
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('invalidRequestReasonProvider')]
    public function testInvalidRequestHasReasonParam(
        string $body,
        string $expectedReason,
    ): void {
        $output = $this->runEndpointWithRawBody($body);

        self::assertSame(400, $output->statusCode);

        $response = $this->decodeResponse($output);

        $this->assertErrorCode($response, 'INVALID_REQUEST');

        self::assertIsArray($response['messages']);
        self::assertIsArray($response['messages']['error']);
        self::assertIsArray($response['messages']['error'][0]);
        self::assertSame(
            ['reason' => $expectedReason],
            $response['messages']['error'][0]['params'] ?? null,
        );
    }

    public function testErrorWithoutVariablePartHasNoParams(): void
    {
        $output = $this->runEndpointWithRawBody('{bad json');

        $response = $this->decodeResponse($output);

        $this->assertErrorCode($response, 'INVALID_JSON');

        self::assertIsArray($response['messages']);
        self::assertIsArray($response['messages']['error']);
        self::assertIsArray($response['messages']['error'][0]);
        self::assertArrayNotHasKey('params', $response['messages']['error'][0]);
    }
}
