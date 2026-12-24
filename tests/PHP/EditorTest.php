<?php

declare(strict_types=1);

namespace Texyla\Tests;

use PHPUnit\Framework\TestCase;
use Texy\Texy;
use Texyla\Editor;

final class EditorTest extends TestCase
{
    private function createTexy(): Texy
    {
        return new Texy();
    }

    public function testGetAttributesContainsMarker(): void
    {
        $attributes = (new Editor())->getAttributes(
            $this->createTexy(),
            '/texyla/preview',
        );

        self::assertArrayHasKey('data-texyla', $attributes);
        self::assertSame('1', $attributes['data-texyla']);
    }

    public function testDefaultThemeIsClassic(): void
    {
        $attributes = (new Editor())->getAttributes(
            $this->createTexy(),
            '/texyla/preview',
        );

        self::assertSame('classic', $attributes['data-theme']);
    }

    public function testGetAttributesContainsEscapedConfigJson(): void
    {
        $attributes = (new Editor())->getAttributes(
            $this->createTexy(),
            '/texyla/preview',
        );

        self::assertArrayHasKey('data-texyla-config', $attributes);

        $value = $attributes['data-texyla-config'];

        // The value is ready for an HTML attribute in quotes.
        self::assertStringNotContainsString('"', $value);
        self::assertStringContainsString('&quot;', $value);

        // To check the JSON, we first decode the HTML entities.
        $json = html_entity_decode($value, ENT_QUOTES | ENT_HTML5, 'UTF-8');

        $decoded = json_decode($json, true, flags: JSON_THROW_ON_ERROR);

        self::assertIsArray($decoded);
        self::assertArrayHasKey('allowedSyntax', $decoded);
        self::assertArrayHasKey('config', $decoded);
        self::assertArrayHasKey('htmlPolicy', $decoded);
        self::assertArrayHasKey('urlPolicy', $decoded);
        self::assertArrayHasKey('htmlOutput', $decoded);
    }

    public function testToolbarAttributeIsOmittedByDefault(): void
    {
        $attributes = (new Editor())->getAttributes(
            $this->createTexy(),
            '/texyla/preview',
        );

        self::assertArrayNotHasKey('data-texyla-toolbar', $attributes);
    }

    public function testToolbarAttributeContainsEncodedJson(): void
    {
        $toolbar = [
            'buttons' => [],
            'layout' => [['type' => 'separator']],
        ];

        $attributes = (new Editor())->getAttributes(
            $this->createTexy(),
            '/texyla/preview',
            toolbar: $toolbar,
        );

        self::assertArrayHasKey('data-texyla-toolbar', $attributes);

        $json = html_entity_decode(
            $attributes['data-texyla-toolbar'],
            ENT_QUOTES | ENT_HTML5,
            'UTF-8',
        );

        self::assertSame(
            $toolbar,
            json_decode($json, true, flags: JSON_THROW_ON_ERROR),
        );
    }

    public function testGetAttributesContainsEndpointAndTheme(): void
    {
        $attributes = (new Editor())->getAttributes(
            $this->createTexy(),
            '/api/preview',
            'dark',
            '/assets',
        );

        self::assertSame('/api/preview', $attributes['data-endpoint']);
        self::assertSame('dark', $attributes['data-theme']);
        self::assertSame('/assets', $attributes['data-assets-base']);
    }

    public function testGetAttributesEscapesEndpointAndTheme(): void
    {
        $attributes = (new Editor())->getAttributes(
            $this->createTexy(),
            '/path?a=1&b="x"',
            'theme"',
        );

        self::assertStringNotContainsString('"', $attributes['data-endpoint']);
        self::assertStringContainsString('&amp;', $attributes['data-endpoint']);
        self::assertStringContainsString('&quot;', $attributes['data-endpoint']);
        self::assertStringContainsString('&quot;', $attributes['data-theme']);
    }

    public function testLanguageAttributesAreOmittedByDefault(): void
    {
        $attributes = (new Editor())->getAttributes(
            $this->createTexy(),
            '/texyla/preview',
        );

        self::assertArrayNotHasKey('data-lang', $attributes);
        self::assertArrayNotHasKey('data-lang-switch', $attributes);
        self::assertArrayNotHasKey('data-lang-list', $attributes);
    }

    public function testGetAttributesContainsNormalizedLanguage(): void
    {
        $attributes = (new Editor())->getAttributes(
            $this->createTexy(),
            '/texyla/preview',
            language: ' EN ',
            languageSwitch: true,
        );

        self::assertSame('en', $attributes['data-lang']);
        self::assertSame('1', $attributes['data-lang-switch']);
    }

    public function testInvalidLanguageThrows(): void
    {
        $this->expectException(\InvalidArgumentException::class);

        (new Editor())->getAttributes(
            $this->createTexy(),
            '/texyla/preview',
            language: 'cs"><script>',
        );
    }

    public function testGetAttributesContainsLanguageList(): void
    {
        $attributes = (new Editor())->getAttributes(
            $this->createTexy(),
            '/texyla/preview',
            language: 'cs',
            languageSwitch: true,
            languages: ['cs', 'en', 'de'],
        );

        self::assertSame('cs,en,de', $attributes['data-lang-list']);
    }

    public function testLanguageListIsNormalizedAndDeduplicated(): void
    {
        $attributes = (new Editor())->getAttributes(
            $this->createTexy(),
            '/texyla/preview',
            languages: [' DE ', 'cs', 'de', 'EN', 'cs'],
        );

        // Trimmed, lowercased, duplicates removed, order of first
        // occurrences kept.
        self::assertSame('de,cs,en', $attributes['data-lang-list']);
    }

    public function testEmptyLanguageListOmitsAttribute(): void
    {
        $attributes = (new Editor())->getAttributes(
            $this->createTexy(),
            '/texyla/preview',
            languages: [],
        );

        self::assertArrayNotHasKey('data-lang-list', $attributes);
    }

    public function testInvalidLanguageInListThrows(): void
    {
        foreach (['en-US', 'e', 'english', '', '../../etc', 'cs"><script>'] as $invalid) {
            try {
                (new Editor())->getAttributes(
                    $this->createTexy(),
                    '/texyla/preview',
                    languages: ['cs', $invalid],
                );
                self::fail('Kód "' . $invalid . '" měl být odmítnut.');
            } catch (\InvalidArgumentException) {
                self::addToAssertionCount(1);
            }
        }
    }

    public function testMaxBytesAttributeIsOmittedByDefault(): void
    {
        $attributes = (new Editor())->getAttributes(
            $this->createTexy(),
            '/texyla/preview',
        );

        self::assertArrayNotHasKey('data-texyla-max-bytes', $attributes);
    }

    public function testMaxBytesAttribute(): void
    {
        $attributes = (new Editor())->getAttributes(
            $this->createTexy(),
            '/texyla/preview',
            maxBytes: 65535,
        );

        self::assertSame('65535', $attributes['data-texyla-max-bytes']);
    }

    public function testInvalidMaxBytesThrows(): void
    {
        $this->expectException(\InvalidArgumentException::class);

        (new Editor())->getAttributes(
            $this->createTexy(),
            '/texyla/preview',
            maxBytes: 0,
        );
    }

}
