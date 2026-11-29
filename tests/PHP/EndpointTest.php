<?php

declare(strict_types=1);

namespace Texyla\Tests;

use PHPUnit\Framework\TestCase;
use Texyla\Endpoint;
use Texyla\Tests\Http\CapturingResponseEmitter;
use Texyla\Tests\Http\StringRequestBodyReader;

final class EndpointTest extends TestCase
{
    /**
     * @param array<string, mixed> $request
     */
    private function runEndpoint(array $request): CapturingResponseEmitter
    {
        $json = json_encode($request, JSON_THROW_ON_ERROR);
        $output = new CapturingResponseEmitter();
        $endpoint = new Endpoint(new StringRequestBodyReader($json), $output);
        $endpoint->handle();

        return $output;
    }

    /**
     * @return array<string, mixed>
     */
    private function decodeResponse(CapturingResponseEmitter $output): array
    {
        self::assertNotNull($output->body);
        $decoded = json_decode($output->body, true, flags: JSON_THROW_ON_ERROR);
        self::assertIsArray($decoded);

        /** @var array<string, mixed> $decoded */
        return $decoded;
    }

    /**
     * @param array<string, mixed> $response
     */
    private function assertErrorCode(array $response, string $expectedCode): void
    {
        self::assertFalse($response['success']);
        self::assertIsArray($response['errors']);
        self::assertArrayHasKey(0, $response['errors']);
        self::assertIsArray($response['errors'][0]);
        self::assertArrayHasKey('code', $response['errors'][0]);
        self::assertSame($expectedCode, $response['errors'][0]['code']);
    }

    public function testSuccessWithEmptyText(): void
    {
        $output = $this->runEndpoint([
            'version' => 1,
            'text' => '',
            'texyConfig' => [],
        ]);

        self::assertSame(200, $output->statusCode);
        $response = $this->decodeResponse($output);
        self::assertTrue($response['success']);
        self::assertIsString($response['html']);
        self::assertSame([], $response['errors']);
    }

    public function testSuccessWithHeading(): void
    {
        $output = $this->runEndpoint([
            'version' => 1,
            'text' => "Nadpis\n======",
            'texyConfig' => [
                'allowedSyntax' => ['heading/underlined' => true],
            ],
        ]);

        self::assertSame(200, $output->statusCode);
        $response = $this->decodeResponse($output);
        self::assertTrue($response['success']);
        self::assertIsString($response['html']);
        self::assertStringContainsString('<h1>', $response['html']);
        self::assertStringContainsString('Nadpis', $response['html']);
    }

    public function testHeadingBlockedByDefault(): void
    {
        $output = $this->runEndpoint([
            'version' => 1,
            'text' => "Nadpis\n======",
            'texyConfig' => [],
        ]);

        $response = $this->decodeResponse($output);
        self::assertTrue($response['success']);
        self::assertIsString($response['html']);
        self::assertStringNotContainsString('<h1>', $response['html']);
    }

    public function testInvalidJson(): void
    {
        $output = new CapturingResponseEmitter();
        $endpoint = new Endpoint(new StringRequestBodyReader('{not json'), $output);
        $endpoint->handle();

        self::assertSame(400, $output->statusCode);
        $response = $this->decodeResponse($output);
        $this->assertErrorCode($response, 'INVALID_JSON');
    }

    public function testEmptyBody(): void
    {
        $output = new CapturingResponseEmitter();
        $endpoint = new Endpoint(new StringRequestBodyReader(''), $output);
        $endpoint->handle();

        self::assertSame(400, $output->statusCode);
        $response = $this->decodeResponse($output);
        $this->assertErrorCode($response, 'INVALID_REQUEST');
    }

    public function testUnsupportedVersion(): void
    {
        $output = $this->runEndpoint([
            'version' => 999,
            'text' => '',
            'texyConfig' => [],
        ]);

        self::assertSame(400, $output->statusCode);
        $response = $this->decodeResponse($output);
        $this->assertErrorCode($response, 'UNSUPPORTED_VERSION');
    }

    public function testMissingText(): void
    {
        $output = $this->runEndpoint([
            'version' => 1,
            'texyConfig' => [],
        ]);

        self::assertSame(400, $output->statusCode);
        $response = $this->decodeResponse($output);
        $this->assertErrorCode($response, 'INVALID_REQUEST');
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

    public function testInvalidAllowedSyntaxValue(): void
    {
        $output = $this->runEndpoint([
            'version' => 1,
            'text' => '',
            'texyConfig' => [
                'allowedSyntax' => ['heading' => 'yes'],
            ],
        ]);

        self::assertSame(400, $output->statusCode);
        $response = $this->decodeResponse($output);
        $this->assertErrorCode($response, 'INVALID_CONFIG');
    }

    public function testRenderMethodUsesSameConfig(): void
    {
        $endpoint = new Endpoint(
            new StringRequestBodyReader(''),
            new CapturingResponseEmitter(),
        );

        $html = $endpoint->render("Nadpis\n======", [
            'allowedSyntax' => ['heading/underlined' => true],
        ]);

        self::assertStringContainsString('<h1>', $html);
        self::assertStringContainsString('Nadpis', $html);
    }
}