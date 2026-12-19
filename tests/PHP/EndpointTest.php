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
     * Ověří úspěšnou odpověď a vrátí ji s konkrétním typem.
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
            'version' => 1,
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
            'version' => 1,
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
            'version' => 1,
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
            'version' => 1,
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
        // Kontrakt vyžaduje objekt; "[]" není "{}".
        $output = $this->runEndpointWithRawBody(
            '{"version":1,"text":"x","texyConfig":[]}',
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
            '{"version":1,"text":"x","texyConfig":["phrase/strong"]}',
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
            'version' => 1,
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
            'version' => 1,
            'text' => '',
        ]);

        self::assertSame(400, $output->statusCode);

        $response = $this->decodeResponse($output);

        $this->assertErrorCode($response, 'INVALID_REQUEST');
    }

    public function testInvalidAllowedSyntaxStructureReturns422(): void
    {
        $output = $this->runEndpoint([
            'version' => 1,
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

    public function testUnknownConfigOptionProducesWarning(): void
    {
        $output = $this->runEndpoint([
            'version' => 1,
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
            'version' => 1,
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

    public function testInputTextExceedingLimitReturns413(): void
    {
        $output = $this->runEndpoint([
            'version' => 1,
            'text' => str_repeat('a', TEXYLA_MAX_INPUT_LENGTH + 1),
            'texyConfig' => (object) [],
        ]);

        self::assertSame(413, $output->statusCode);

        $response = $this->decodeResponse($output);

        $this->assertErrorCode($response, 'INPUT_TOO_LARGE');
    }

    public function testInputLengthUsesCharactersInsteadOfBytes(): void
    {
        $text = str_repeat('á', 1000);

        $output = $this->runEndpoint([
            'version' => 1,
            'text' => $text,
            'texyConfig' => (object) [],
        ]);

        self::assertSame(200, $output->statusCode);

        $response = $this->assertSuccessfulResponse(
            $this->decodeResponse($output),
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
            'version' => 1,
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
            'version' => 1,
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
                'version' => 1,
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
     * Integrační tok lokalizované zprávy, PHP polovina: endpoint pro
     * fixturu vrátí přesně zprávu, kterou JS polovina testu zobrazí.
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
                'version' => 1,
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
                'version' => 1,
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
                'version' => 1,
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
                'version' => 1,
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
            'version' => 1,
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
                'version' => 1,
                'text' => '<script>alert(1)</script>',
                'texyConfig' => (object) [
                    'allowedSyntax' => ['html/tag'],
                    'htmlPolicy' => (object) [
                        'allowedTags' => true,
                    ],
                ],
            ],
            serverConfig: [],  // explicitně bez stropu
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
            ['version' => 1, 'text' => '', 'texyConfig' => (object) []],
            'GET',
        );

        self::assertSame(405, $output->statusCode);
        $response = $this->decodeResponse($output);
        $this->assertErrorCode($response, 'METHOD_NOT_ALLOWED');
    }

    public function testRejectsWrongContentType(): void
    {
        $output = $this->runEndpoint(
            ['version' => 1, 'text' => '', 'texyConfig' => (object) []],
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
            ['version' => 1, 'text' => '', 'texyConfig' => (object) []],
            'POST',
            'text/plain',
        );

        self::assertSame(415, $output->statusCode);
    }

    public function testAcceptsExactJsonContentType(): void
    {
        $output = $this->runEndpoint(
            ['version' => 1, 'text' => '', 'texyConfig' => (object) []],
            'POST',
            'application/json; charset=utf-8',
        );

        self::assertSame(200, $output->statusCode);
    }

    public function testResponseHeaders(): void
    {
        $output = $this->runEndpoint(
            ['version' => 1, 'text' => '', 'texyConfig' => (object) []],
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
                'version' => 1,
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
                '{"version":1,"text":5,"texyConfig":{}}',
                'text_not_string',
            ],
            'chybí texyConfig' => [
                '{"version":1,"text":""}',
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
