<?php

declare(strict_types=1);

namespace Texyla\Tests;

use PHPUnit\Framework\TestCase;
use Texy\Texy;
use Texyla\Config;

final class ConfigTest extends TestCase
{
    public function testExtractReturnsSerializableData(): void
    {
        $texy = new Texy();
        $texy->allowedSyntax['phrase/strong'] = true;

        $config = Config::extract($texy);

        self::assertArrayHasKey('allowedSyntax', $config);
        self::assertArrayHasKey('config', $config);
        self::assertArrayHasKey('htmlPolicy', $config);
        self::assertTrue($config['allowedSyntax']['phrase/strong']);
    }

    public function testApplyDisablesEverythingByDefault(): void
    {
        $texy = new Texy();

        // Po apply s prázdným config musí být vše false.
        Config::apply($texy, []);

        self::assertNotEmpty($texy->allowedSyntax);

        foreach ($texy->allowedSyntax as $enabled) {
            self::assertFalse($enabled);
        }

        self::assertFalse($texy->htmlPolicy->allowedTags);
        self::assertFalse($texy->htmlPolicy->allowedClasses);
        self::assertFalse($texy->htmlPolicy->allowedStyles);
    }

    public function testApplyEnablesOnlyWhatIsConfigured(): void
    {
        $texy = new Texy();

        Config::apply($texy, [
            'allowedSyntax' => [
                'phrase/strong' => true,
            ],
        ]);

        self::assertTrue($texy->allowedSyntax['phrase/strong']);
        self::assertFalse($texy->allowedSyntax['phrase/em']);
        self::assertFalse($texy->allowedSyntax['heading/surrounded']);
    }

    public function testApplyRejectsInvalidAllowedSyntax(): void
    {
        $this->expectException(\InvalidArgumentException::class);

        Config::apply(new Texy(), ['allowedSyntax' => 'not-an-array']);
    }

    public function testApplyRejectsInvalidAllowedSyntaxValue(): void
    {
        $this->expectException(\InvalidArgumentException::class);

        Config::apply(new Texy(), ['allowedSyntax' => ['phrase/strong' => 'yes']]);
    }

    public function testApplyRejectsInvalidConfig(): void
    {
        $this->expectException(\InvalidArgumentException::class);

        Config::apply(new Texy(), ['config' => 'not-an-array']);
    }

    public function testApplyRejectsInvalidHtmlPolicy(): void
    {
        $this->expectException(\InvalidArgumentException::class);

        Config::apply(new Texy(), ['htmlPolicy' => 'not-an-array']);
    }

    public function testToJsonProducesValidHtmlSafeJson(): void
    {
        $original = ['foo' => '<script>"x"</script>'];

        $json = Config::toJson($original);

        // HTML citlivé znaky nesmí být ve výstupu přímo.
        self::assertStringNotContainsString('<', $json);
        self::assertStringNotContainsString('>', $json);
        self::assertStringNotContainsString("'", $json);

        // Uvozovky uvnitř hodnoty jsou zakódované JSON_HEX_QUOT.
        self::assertStringContainsString('\u0022', $json);

        // Strukturální uvozovky JSON zůstávají zachované.
        self::assertStringContainsString('"foo"', $json);

        $decoded = json_decode($json, true, flags: JSON_THROW_ON_ERROR);

        self::assertIsArray($decoded);
        self::assertSame($original, $decoded);
    }
}