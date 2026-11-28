<?php

declare(strict_types=1);

namespace Texyla\Tests;

use PHPUnit\Framework\TestCase;
use Texyla\Config\EditorConfig;
use Texyla\Config\TexyConfig;
use Texyla\Editor;

final class EditorTest extends TestCase
{
    public function testGetConfigJsonReturnsVersionedJson(): void
    {
        $json = (new Editor())->getConfigJson();
        $decoded = json_decode($json, true, flags: JSON_THROW_ON_ERROR);

        self::assertIsArray($decoded);
        self::assertArrayHasKey('version', $decoded);
        self::assertSame(1, $decoded['version']);
        self::assertArrayHasKey('editor', $decoded);
        self::assertArrayHasKey('texy', $decoded);
    }

    public function testGetConfigJsonContainsEditorAndTexyData(): void
    {
        $editorConfig = new EditorConfig(buttons: ['bold', 'preview'], theme: 'dark');
        $texyConfig = new TexyConfig(
            allowedSyntax: ['heading' => true],
            allowedTags: ['strong' => [], 'a' => ['href']],
        );

        $json = (new Editor())->getConfigJson($editorConfig, $texyConfig);
        $decoded = json_decode($json, true, flags: JSON_THROW_ON_ERROR);

        self::assertIsArray($decoded);
        self::assertIsArray($decoded['editor']);
        self::assertIsArray($decoded['texy']);
        self::assertSame(['bold', 'preview'], $decoded['editor']['buttons']);
        self::assertSame('dark', $decoded['editor']['theme']);
        self::assertSame(['heading' => true], $decoded['texy']['allowedSyntax']);
    }

    public function testGetAttributesContainsMarker(): void
    {
        $attributes = (new Editor())->getAttributes();

        self::assertArrayHasKey('data-texyla', $attributes);
        self::assertSame('1', $attributes['data-texyla']);
    }

    public function testGetAttributesEscapesValues(): void
    {
        $editorConfig = new EditorConfig(buttons: ['bold'], theme: 'default');

        $attributes = (new Editor())->getAttributes($editorConfig);

        self::assertArrayHasKey('data-texyla-config', $attributes);
        $value = $attributes['data-texyla-config'];

        // JSON obsahuje uvozovky, které musí být escapované pro HTML atribut
        self::assertStringNotContainsString('"', $value);
        self::assertStringContainsString('&quot;', $value);
    }

    public function testGetAttributesIsEscapedVersionOfConfigJson(): void
    {
        $editorConfig = new EditorConfig(buttons: ['a"b'], theme: 'x&y');
        $editor = new Editor();

        $raw = $editor->getConfigJson($editorConfig);
        $attributes = $editor->getAttributes($editorConfig);

        $expectedEscaped = htmlspecialchars($raw, ENT_QUOTES | ENT_HTML5, 'UTF-8');
        self::assertSame($expectedEscaped, $attributes['data-texyla-config']);
    }

    public function testGetConfigJsonContainsNewEditorConfigFields(): void
    {
        $editorConfig = new EditorConfig(
            theme: 'dark',
            endpointUrl: '/api/preview',
            assetsBaseUrl: '/assets/texyla',
            debug: true,
        );

        $json = (new Editor())->getConfigJson($editorConfig);
        $decoded = json_decode($json, true, flags: JSON_THROW_ON_ERROR);

        self::assertIsArray($decoded);
        self::assertIsArray($decoded['editor']);
        self::assertSame('dark', $decoded['editor']['theme']);
        self::assertSame('/api/preview', $decoded['editor']['endpointUrl']);
        self::assertSame('/assets/texyla', $decoded['editor']['assetsBaseUrl']);
        self::assertTrue($decoded['editor']['debug']);
    }


    }