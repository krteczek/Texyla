<?php

declare(strict_types=1);

namespace Texyla\Tests;

use PHPUnit\Framework\TestCase;
use Texy\Texy;
use Texyla\Config;
use Texyla\Endpoint;

/**
 * URL scheme policy: the contract carries scheme lists, never a
 * pattern. The lists are validated against the shared url-schemes
 * registry and intersected with the server cap. An empty list means
 * no scheme allowed. A pattern is parsed only in extract(), on the
 * trusted side of the host application.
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
     * @param list<string> $schemes
     *
     * @return array<string, mixed>
     */
    private function configWithLinkSchemes(array $schemes): array
    {
        return [
            'allowedSyntax' => ['phrase/link', 'link/url', 'link/reference'],
            'urlPolicy' => [
                'linkSchemes' => $schemes,
                'imageSchemes' => [],
            ],
        ];
    }

    public function testClientNarrowsFreely(): void
    {
        $html = $this->render(
            '"web":[https://example.com] a "mail":[mailto:a@example.com]',
            $this->configWithLinkSchemes(['https']),
            ['urlPolicy' => ['linkSchemes' => ['http', 'https', 'mailto']]],
        );

        self::assertStringContainsString('href="https://example.com"', $html);
        self::assertStringNotContainsString('href="mailto:', $html);
    }

    public function testClientBroadensOnlyUpToServerCap(): void
    {
        $html = $this->render(
            '"telefon":[tel:123] a "web":[https://example.com]',
            $this->configWithLinkSchemes(['https', 'tel']),
            ['urlPolicy' => ['linkSchemes' => ['http', 'https', 'tel']]],
        );

        self::assertStringContainsString('href="tel:123"', $html);
        self::assertStringContainsString('href="https://example.com"', $html);
    }

    public function testSchemeAboveServerCapFallsOutWithWarning(): void
    {
        $constrained = Config::constrain(
            $this->configWithLinkSchemes(['https', 'tel']),
            ['urlPolicy' => ['linkSchemes' => ['http', 'https']]],
        );

        $urlPolicy = $constrained['config']['urlPolicy'] ?? null;
        self::assertIsArray($urlPolicy);
        self::assertSame(['https'], $urlPolicy['linkSchemes'] ?? null);
        self::assertSame(
            ['SERVER_RESTRICTED_URL_POLICY'],
            array_column($constrained['messages']['warning'], 'code'),
        );
        self::assertSame(
            'linkSchemes',
            $constrained['messages']['warning'][0]['params']['option'] ?? null,
        );

        $html = $this->render(
            '"telefon":[tel:123]',
            $this->configWithLinkSchemes(['https', 'tel']),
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
            $this->configWithLinkSchemes(['https', 'mailto', 'tel']),
            [],
        );

        self::assertStringNotContainsString('href="tel:123"', $html);
        self::assertStringContainsString('href="https://example.com"', $html);
        self::assertStringContainsString('href="mailto:a', $html);
    }

    public function testExplicitNullCapSectionIsHardError(): void
    {
        // A missing section means shipped defaults (above), but an
        // explicit null is a structurally invalid cap, like a null in
        // any other cap section — not a missing section.
        $this->expectException(\InvalidArgumentException::class);
        $this->expectExceptionMessage(
            'Server config "urlPolicy" must be an object.',
        );
        Config::constrain([], ['urlPolicy' => null]);
    }

    public function testEmptySchemeListForbidsEveryScheme(): void
    {
        $html = $this->render(
            '"web":[https://example.com] a "relativní":[/cesta]',
            $this->configWithLinkSchemes([]),
            ['urlPolicy' => ['linkSchemes' => ['http', 'https']]],
        );

        self::assertStringNotContainsString('href="https://example.com"', $html);
        // Relative URLs have no scheme and still pass.
        self::assertStringContainsString('href="/cesta"', $html);
    }

    public function testSchemeOutsideRegistryIsRejected(): void
    {
        $texy = new Texy();
        $messages = Config::apply(
            $texy,
            $this->configWithLinkSchemes(['javascript', 'https']),
        );

        self::assertSame(
            ['INVALID_URL_POLICY_VALUE'],
            array_column($messages['error'], 'code'),
        );
        self::assertSame('scheme_list', $messages['error'][0]['params']['reason'] ?? null);
        // Safe default stays: nothing passes, not even https.
        self::assertSame('~(?!)~A', $texy->urlPolicy->linkPattern);
        self::assertFalse($texy->urlPolicy->isLinkAllowed('javascript:alert(1)'));
        self::assertFalse($texy->urlPolicy->isLinkAllowed('https://example.com'));
        self::assertTrue($texy->urlPolicy->isLinkAllowed('/cesta'));
    }

    public function testPatternFromClientIsRejected(): void
    {
        // The contract carries lists; a pattern string (including a
        // ReDoS shape) is not a list and is rejected as a whole.
        foreach (['~(https?:)+$~A', '~https?:~A', null, 42] as $value) {
            $texy = new Texy();
            $messages = Config::apply($texy, [
                'urlPolicy' => ['linkSchemes' => $value, 'imageSchemes' => []],
            ]);

            self::assertSame(
                ['INVALID_URL_POLICY_VALUE'],
                array_column($messages['error'], 'code'),
            );
            self::assertSame('~(?!)~A', $texy->urlPolicy->linkPattern);
        }
    }

    public function testDuplicatesAreDeduplicatedInRegistryOrder(): void
    {
        $texy = new Texy();
        $messages = Config::apply(
            $texy,
            $this->configWithLinkSchemes(['tel', 'https', 'tel', 'http']),
        );

        self::assertSame([], $messages['error']);
        self::assertSame('~http:|https:|tel:~A', $texy->urlPolicy->linkPattern);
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
                    'linkSchemes' => ['https'],
                    'imageSchemes' => ['https'],
                ],
            ],
            ['urlPolicy' => ['imageSchemes' => []]],
        );

        self::assertStringNotContainsString('<img', $html);
    }

    public function testExtractConvertsHostPatternIncludingShorthand(): void
    {
        $texy = new Texy();
        $texy->urlPolicy->linkPattern = '~https?:|ftp:|mailto:~A';
        $texy->urlPolicy->imagePattern = '~https:~A';

        $config = Config::extract($texy);

        self::assertSame(
            ['http', 'https', 'ftp', 'mailto'],
            $config['urlPolicy']['linkSchemes'],
        );
        self::assertSame(['https'], $config['urlPolicy']['imageSchemes']);
        self::assertSame([], $config['warnings']);
    }

    public function testExtractExoticPatternBecomesEmptyListWithWarning(): void
    {
        foreach (['~(https?:)+$~A', '~javascript:|https:~A', '~https?:.*~A'] as $pattern) {
            $texy = new Texy();
            $texy->urlPolicy->linkPattern = $pattern;
            $texy->urlPolicy->imagePattern = '~https?:~A';

            // The host page must not crash over its own configuration.
            $config = Config::extract($texy);

            self::assertSame([], $config['urlPolicy']['linkSchemes'], $pattern);
            self::assertSame(['http', 'https'], $config['urlPolicy']['imageSchemes']);
            self::assertCount(1, $config['warnings'], $pattern);
            self::assertSame('unsupported-url-policy', $config['warnings'][0]['code']);
            self::assertSame('linkSchemes', $config['warnings'][0]['option'] ?? null);
            self::assertSame(
                'linkSchemes',
                $config['warnings'][0]['params']['option'] ?? null,
            );
        }
    }

    public function testDefaultTexyExtractRoundTripForbidsSchemes(): void
    {
        // A default new Texy() has null patterns ("no restriction" in
        // Texy); they extract as empty scheme lists, and the extracted
        // configuration must be accepted by apply().
        $config = Config::extract(new Texy());
        self::assertSame([], $config['urlPolicy']['linkSchemes']);
        self::assertSame([], $config['urlPolicy']['imageSchemes']);
        self::assertSame([], $config['warnings']);
        unset($config['warnings']);

        $restored = new Texy();
        $messages = Config::apply($restored, $config);

        self::assertSame([], $messages['error']);
        self::assertFalse($restored->urlPolicy->isLinkAllowed('https://example.com'));
        self::assertTrue($restored->urlPolicy->isLinkAllowed('/cesta'));
    }
}
