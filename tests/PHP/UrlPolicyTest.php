<?php

declare(strict_types=1);

namespace Texyla\Tests;

use PHPUnit\Framework\TestCase;
use Texy\Texy;
use Texyla\Config;
use Texyla\Endpoint;

/**
 * URL scheme policy: the client pattern is parsed into schemes, never
 * executed, intersected with the server cap, and bounded by the shared
 * url-schemes registry. Null/empty means no scheme allowed.
 */
final class UrlPolicyTest extends TestCase
{
    /**
     * @param array<string, mixed> $texyConfig
     * @param array<string, mixed> $serverConfig
     */
    private function render(
        string $text,
        array $texyConfig,
        array $serverConfig = [],
    ): string {
        $endpoint = new Endpoint();

        return $endpoint->render($text, $texyConfig, $serverConfig);
    }

    /**
     * @return array<string, mixed>
     */
    private function configWithLinkPattern(?string $pattern): array
    {
        return [
            'allowedSyntax' => ['phrase/link', 'link/url', 'link/reference'],
            'urlPolicy' => [
                'linkPattern' => $pattern,
                'imagePattern' => null,
            ],
        ];
    }

    public function testClientNarrowsFreely(): void
    {
        $html = $this->render(
            '"web":[https://example.com] a "mail":[mailto:a@example.com]',
            $this->configWithLinkPattern('~https:~A'),
            ['urlPolicy' => ['linkSchemes' => ['http', 'https', 'mailto']]],
        );

        self::assertStringContainsString('href="https://example.com"', $html);
        self::assertStringNotContainsString('href="mailto:', $html);
    }

    public function testClientBroadensOnlyUpToServerCap(): void
    {
        $html = $this->render(
            '"telefon":[tel:123] a "web":[https://example.com]',
            $this->configWithLinkPattern('~https:|tel:~A'),
            ['urlPolicy' => ['linkSchemes' => ['http', 'https', 'tel']]],
        );

        self::assertStringContainsString('href="tel:123"', $html);
        self::assertStringContainsString('href="https://example.com"', $html);
    }

    public function testSchemeAboveServerCapFallsOutWithWarning(): void
    {
        $constrained = Config::constrain(
            $this->configWithLinkPattern('~https:|tel:~A'),
            ['urlPolicy' => ['linkSchemes' => ['http', 'https']]],
        );

        $urlPolicy = $constrained['config']['urlPolicy'] ?? null;
        self::assertIsArray($urlPolicy);
        self::assertSame('~https:~A', $urlPolicy['linkPattern'] ?? null);
        self::assertSame(
            ['SERVER_RESTRICTED_URL_POLICY'],
            array_column($constrained['messages']['warning'], 'code'),
        );

        $html = $this->render(
            '"telefon":[tel:123]',
            $this->configWithLinkPattern('~https:|tel:~A'),
            ['urlPolicy' => ['linkSchemes' => ['http', 'https']]],
        );
        self::assertStringNotContainsString('href="tel:123"', $html);
    }

    public function testMissingCapSectionUsesShippedDefaults(): void
    {
        // No urlPolicy section at all: shipped defaults
        // (http/https/ftp/mailto) apply, tel falls out.
        $html = $this->render(
            '"telefon":[tel:123] a "web":[https://example.com] a "mail":[mailto:a@example.com]',
            $this->configWithLinkPattern('~https:|mailto:|tel:~A'),
            [],
        );

        self::assertStringNotContainsString('href="tel:123"', $html);
        self::assertStringContainsString('href="https://example.com"', $html);
        self::assertStringContainsString('href="mailto:a', $html);
    }

    public function testNullAndEmptyPatternForbidEveryScheme(): void
    {
        foreach ([null, ''] as $pattern) {
            $html = $this->render(
                '"web":[https://example.com] a "relativní":[/cesta]',
                $this->configWithLinkPattern($pattern),
                ['urlPolicy' => ['linkSchemes' => ['http', 'https']]],
            );

            self::assertStringNotContainsString('href="https://example.com"', $html);
            // Relative URLs have no scheme and still pass.
            self::assertStringContainsString('href="/cesta"', $html);
        }
    }

    public function testSchemeOutsideRegistryIsRejected(): void
    {
        $texy = new Texy();
        $messages = Config::apply(
            $texy,
            $this->configWithLinkPattern('~javascript:|https:~A'),
        );

        self::assertSame(
            ['INVALID_URL_POLICY_VALUE'],
            array_column($messages['error'], 'code'),
        );
        self::assertSame('pattern', $messages['error'][0]['params']['reason'] ?? null);
        // Safe default stays: nothing passes, not even https.
        self::assertSame('~(?!)~A', $texy->urlPolicy->linkPattern);
        self::assertFalse($texy->urlPolicy->isLinkAllowed('javascript:alert(1)'));
        self::assertFalse($texy->urlPolicy->isLinkAllowed('https://example.com'));
        self::assertTrue($texy->urlPolicy->isLinkAllowed('/cesta'));
    }

    public function testRedosPatternShapeIsRejected(): void
    {
        foreach ([
            '~(https?:)+$~A',
            '~https?:.*~A',
            '~(a|aa)+:~A',
            'https?:',
            '~https?:~',
            '~https?:~Ai',
            '~HTTPS:~A',
        ] as $pattern) {
            $texy = new Texy();
            $messages = Config::apply(
                $texy,
                $this->configWithLinkPattern($pattern),
            );

            self::assertSame(
                ['INVALID_URL_POLICY_VALUE'],
                array_column($messages['error'], 'code'),
                'Pattern: ' . $pattern,
            );
            self::assertSame('~(?!)~A', $texy->urlPolicy->linkPattern);
        }
    }

    public function testServerCapSchemeOutsideRegistryIsHardError(): void
    {
        $this->expectException(\InvalidArgumentException::class);
        Config::constrain([], [
            'urlPolicy' => ['linkSchemes' => ['https', 'javascript']],
        ]);
    }

    public function testImageSchemesAreCappedSeparately(): void
    {
        $html = $this->render(
            '[* https://example.com/obrazek.jpg *]',
            [
                'allowedSyntax' => ['image'],
                'urlPolicy' => [
                    'linkPattern' => '~https:~A',
                    'imagePattern' => '~https:~A',
                ],
            ],
            ['urlPolicy' => ['imageSchemes' => []]],
        );

        self::assertStringNotContainsString('<img', $html);
    }

    public function testDefaultTexyExtractRoundTripForbidsSchemes(): void
    {
        // A default new Texy() has null patterns ("no restriction" in
        // Texy); in the contract that reads as "no scheme allowed", and
        // the extracted configuration must be accepted by apply().
        $config = Config::extract(new Texy());
        unset($config['warnings']);
        self::assertNull($config['urlPolicy']['linkPattern']);

        $restored = new Texy();
        $messages = Config::apply($restored, $config);

        self::assertSame([], $messages['error']);
        self::assertFalse($restored->urlPolicy->isLinkAllowed('https://example.com'));
        self::assertTrue($restored->urlPolicy->isLinkAllowed('/cesta'));
    }
}
