<?php

declare(strict_types=1);

namespace Texyla\Tests;

use PHPUnit\Framework\TestCase;
use Texy\Texy;
use Texyla\Config;

final class ConfigTest extends TestCase
{
    public function testLoadValidSyntaxKeysReturnsList(): void
    {
        $keys = Config::loadValidSyntaxKeys();

        self::assertContains('phrase/strong', $keys);
        self::assertContains('phrase/em', $keys);
        self::assertContains('phrase/code', $keys);
        self::assertContains('heading/underlined', $keys);
        self::assertContains('heading/surrounded', $keys);
    }

    public function testLoadValidSyntaxKeysCachesResult(): void
    {
        $a = Config::loadValidSyntaxKeys();
        $b = Config::loadValidSyntaxKeys();

        self::assertSame($a, $b);
    }

    public function testLoadServerConfigReadsSecurityFile(): void
    {
        $serverConfig = Config::loadServerConfig();

        self::assertArrayHasKey('allowedSyntax', $serverConfig);
        self::assertIsArray($serverConfig['allowedSyntax']);

        self::assertContains('phrase/strong', $serverConfig['allowedSyntax']);

        // Raw HTML není ve výchozím stropu povolený.
        self::assertNotContains('html/tag', $serverConfig['allowedSyntax']);
        self::assertNotContains('script', $serverConfig['allowedSyntax']);
    }

    public function testLoadServerConfigPrefersApplicationDirectory(): void
    {
        $dir = $this->makeTempConfigDir(
            json_encode(
                ['serverConfig' => ['allowedSyntax' => ['phrase/em']]],
                JSON_THROW_ON_ERROR,
            ),
        );

        try {
            $serverConfig = Config::loadServerConfig($dir);

            self::assertSame(['phrase/em'], $serverConfig['allowedSyntax']);
        } finally {
            $this->removeTempConfigDir($dir);
        }
    }

    public function testLoadServerConfigFallsBackToBundledFile(): void
    {
        $dir = $this->makeTempConfigDir(null);

        try {
            $serverConfig = Config::loadServerConfig($dir);

            self::assertArrayHasKey('allowedSyntax', $serverConfig);

            $allowed = $serverConfig['allowedSyntax'];

            self::assertIsArray($allowed);
            self::assertContains('phrase/strong', $allowed);
        } finally {
            $this->removeTempConfigDir($dir);
        }
    }

    public function testLoadServerConfigRejectsInvalidApplicationFile(): void
    {
        $dir = $this->makeTempConfigDir('{ toto není json');

        try {
            $this->expectException(\RuntimeException::class);

            Config::loadServerConfig($dir);
        } finally {
            $this->removeTempConfigDir($dir);
        }
    }

    #[\PHPUnit\Framework\Attributes\RunInSeparateProcess]
    #[\PHPUnit\Framework\Attributes\PreserveGlobalState(false)]
    public function testLoadServerConfigUsesConfigDirConstant(): void
    {
        $dir = $this->makeTempConfigDir(
            json_encode(
                ['serverConfig' => ['allowedSyntax' => ['phrase/em']]],
                JSON_THROW_ON_ERROR,
            ),
        );

        define('TEXYLA_CONFIG_DIR', $dir);

        try {
            $serverConfig = Config::loadServerConfig();

            self::assertSame(['phrase/em'], $serverConfig['allowedSyntax']);
        } finally {
            $this->removeTempConfigDir($dir);
        }
    }

    private function makeTempConfigDir(?string $contents): string
    {
        $dir = sys_get_temp_dir()
            . DIRECTORY_SEPARATOR
            . 'texyla_config_'
            . bin2hex(random_bytes(6));

        self::assertTrue(mkdir($dir));

        if ($contents !== null) {
            self::assertNotFalse(
                file_put_contents(
                    $dir . DIRECTORY_SEPARATOR . 'texyla-security.json',
                    $contents,
                ),
            );
        }

        return $dir;
    }

    private function removeTempConfigDir(string $dir): void
    {
        $file = $dir . DIRECTORY_SEPARATOR . 'texyla-security.json';

        if (is_file($file)) {
            unlink($file);
        }

        rmdir($dir);
    }

    public function testExtractReturnsListOfStrings(): void
    {
        $texy = new Texy();
        $texy->allowedSyntax = [];
        $texy->allowedSyntax['phrase/strong'] = true;
        $texy->allowedSyntax['phrase/em'] = true;
        $texy->allowedSyntax['phrase/code'] = false;

        $config = Config::extract($texy);

        self::assertSame(
            ['phrase/strong', 'phrase/em'],
            $config['allowedSyntax'],
        );

        self::assertSame([], $config['warnings']);
    }

    public function testExtractFiltersCustomSyntaxToWarnings(): void
    {
        $texy = new Texy();
        $texy->allowedSyntax = [];
        $texy->allowedSyntax['blog/mention'] = true;
        $texy->allowedSyntax['phrase/strong'] = true;

        $config = Config::extract($texy);

        self::assertSame(['phrase/strong'], $config['allowedSyntax']);
        self::assertCount(1, $config['warnings']);
        self::assertSame('unknown-syntax', $config['warnings'][0]['code']);
        self::assertSame('blog/mention', $config['warnings'][0]['syntax']);

        self::assertStringContainsString(
            'Z důvodu bezpečnosti',
            $config['warnings'][0]['message'],
        );
    }

    public function testExtractEmptyAllowedSyntax(): void
    {
        $texy = new Texy();
        $texy->allowedSyntax = [];

        $config = Config::extract($texy);

        self::assertSame([], $config['allowedSyntax']);
        self::assertSame([], $config['warnings']);
    }

    public function testApplyListEnablesOnlyListed(): void
    {
        $texy = new Texy();

        $messages = Config::apply($texy, [
            'allowedSyntax' => ['phrase/strong', 'phrase/em'],
        ]);

        self::assertTrue($texy->allowedSyntax['phrase/strong']);
        self::assertTrue($texy->allowedSyntax['phrase/em']);
        self::assertFalse($texy->allowedSyntax['phrase/code']);

        self::assertSame([], $messages['error']);
        self::assertSame([], $messages['warning']);
    }

    public function testApplyEmptyListDisablesAll(): void
    {
        $texy = new Texy();

        $messages = Config::apply($texy, [
            'allowedSyntax' => [],
        ]);

        self::assertFalse($texy->allowedSyntax['phrase/strong']);
        self::assertFalse($texy->allowedSyntax['phrase/em']);

        self::assertSame([], $messages['error']);
        self::assertSame([], $messages['warning']);
    }

    public function testApplyUnknownSyntaxProducesWarning(): void
    {
        $texy = new Texy();

        $messages = Config::apply($texy, [
            'allowedSyntax' => ['phrase/neexistuje'],
        ]);

        self::assertFalse($texy->allowedSyntax['phrase/strong']);

        self::assertSame([], $messages['error']);
        self::assertCount(1, $messages['warning']);

        self::assertSame(
            'UNKNOWN_SYNTAX',
            $messages['warning'][0]['code'],
        );
    }

    public function testApplyCustomSyntaxProducesWarning(): void
    {
        $texy = new Texy();

        $messages = Config::apply($texy, [
            'allowedSyntax' => ['blog/mention'],
        ]);

        self::assertSame([], $messages['error']);
        self::assertCount(1, $messages['warning']);

        self::assertSame(
            'UNKNOWN_SYNTAX',
            $messages['warning'][0]['code'],
        );
    }

    public function testApplyNonStringProducesError(): void
    {
        $texy = new Texy();

        $messages = Config::apply($texy, [
            'allowedSyntax' => [42],
        ]);

        self::assertCount(1, $messages['error']);
        self::assertSame(
            'INVALID_ALLOWED_SYNTAX_ITEM',
            $messages['error'][0]['code'],
        );

        self::assertSame([], $messages['warning']);
    }

    public function testApplyAcceptsKnownLocale(): void
    {
        $texy = new Texy();

        $messages = Config::apply($texy, ['config' => ['locale' => 'en']]);

        self::assertSame([], $messages['error']);
        self::assertSame('en', $texy->config->locale);
    }

    public function testApplyRejectsUnknownLocale(): void
    {
        $texy = new Texy();
        $before = $texy->config->locale;

        $messages = Config::apply($texy, ['config' => ['locale' => 'xx']]);

        self::assertCount(1, $messages['error']);
        self::assertSame(
            'INVALID_TEXY_CONFIG_VALUE',
            $messages['error'][0]['code'],
        );
        self::assertStringContainsString(
            'config.locale must be one of:',
            $messages['error'][0]['message'],
        );
        self::assertSame($before, $texy->config->locale);
    }

    public function testApplyLimitsHeadingIdPrefixLength(): void
    {
        $texy = new Texy();

        $ok = Config::apply($texy, [
            'config' => ['headingIdPrefix' => str_repeat('ú', 64)],
        ]);

        self::assertSame([], $ok['error']);

        $tooLong = Config::apply($texy, [
            'config' => ['headingIdPrefix' => str_repeat('a', 65)],
        ]);

        self::assertCount(1, $tooLong['error']);
        self::assertSame(
            'INVALID_TEXY_CONFIG_VALUE',
            $tooLong['error'][0]['code'],
        );
        self::assertSame(str_repeat('ú', 64), $texy->config->headingIdPrefix);
    }

    /**
     * @return array<string, array{mixed, bool}>
     */
    public static function hyphenationWordLimitProvider(): array
    {
        return [
            'nula' => [0, true],
            'výchozí' => [20, true],
            'horní mez' => [1000, true],
            'nad mezí' => [1001, false],
            'záporné' => [-1, false],
            'obří číslo' => [PHP_INT_MAX, false],
            'řetězec' => ['5', false],
            'bool' => [true, false],
        ];
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('hyphenationWordLimitProvider')]
    public function testApplyHyphenationWordLimitBounds(
        mixed $value,
        bool $valid,
    ): void {
        $texy = new Texy();
        $before = $texy->config->hyphenationWordLimit;

        $messages = Config::apply($texy, [
            'config' => ['hyphenationWordLimit' => $value],
        ]);

        if ($valid) {
            self::assertSame([], $messages['error']);
            self::assertSame($value, $texy->config->hyphenationWordLimit);

            return;
        }

        self::assertCount(1, $messages['error']);
        self::assertSame(
            'INVALID_TEXY_CONFIG_VALUE',
            $messages['error'][0]['code'],
        );
        self::assertSame($before, $texy->config->hyphenationWordLimit);
    }

    public function testConstrainRejectsServerConfigOutOfBounds(): void
    {
        $this->expectException(\InvalidArgumentException::class);

        Config::constrain([], ['config' => ['hyphenationWordLimit' => 5000]]);
    }

    public function testConstrainRejectsTooLongServerHeadingIdPrefix(): void
    {
        $this->expectException(\InvalidArgumentException::class);

        Config::constrain(
            [],
            ['config' => ['headingIdPrefix' => str_repeat('a', 65)]],
        );
    }

    public function testApplyAssociativeArrayProducesError(): void
    {
        $texy = new Texy();

        $messages = Config::apply($texy, [
            'allowedSyntax' => ['phrase/strong' => true],
        ]);

        self::assertCount(1, $messages['error']);
        self::assertSame(
            'INVALID_ALLOWED_SYNTAX',
            $messages['error'][0]['code'],
        );

        self::assertSame([], $messages['warning']);
    }

    public function testConstrainWithoutServerConfigKeepsRequested(): void
    {
        $requested = [
            'allowedSyntax' => ['phrase/strong'],
            'config' => ['typography' => false],
        ];

        $result = Config::constrain($requested, []);

        self::assertSame($requested, $result['config']);
        self::assertSame([], $result['messages']['warning']);
    }

    public function testConstrainIntersectsAllowedSyntax(): void
    {
        $result = Config::constrain(
            ['allowedSyntax' => ['phrase/strong', 'phrase/em', 'phrase/code']],
            ['allowedSyntax' => ['phrase/em']],
        );

        self::assertSame(
            ['allowedSyntax' => ['phrase/em']],
            $result['config'],
        );

        self::assertCount(2, $result['messages']['warning']);
        self::assertSame(
            'SERVER_RESTRICTED_SYNTAX',
            $result['messages']['warning'][0]['code'],
        );
    }

    public function testConstrainDoesNotWidenAllowedSyntax(): void
    {
        $result = Config::constrain(
            ['allowedSyntax' => ['phrase/em']],
            ['allowedSyntax' => ['phrase/strong', 'phrase/em']],
        );

        self::assertSame(
            ['allowedSyntax' => ['phrase/em']],
            $result['config'],
        );
        self::assertSame([], $result['messages']['warning']);
    }

    public function testConstrainForbidsRawHtml(): void
    {
        $result = Config::constrain(
            ['htmlPolicy' => ['allowedTags' => true]],
            ['htmlPolicy' => ['allowedTags' => ['a' => ['href']]]],
        );

        self::assertSame(
            ['htmlPolicy' => ['allowedTags' => ['a' => ['href']]]],
            $result['config'],
        );
    }

    public function testConstrainNarrowsTagAttributes(): void
    {
        $result = Config::constrain(
            ['htmlPolicy' => ['allowedTags' => ['a' => ['href', 'onclick']]]],
            ['htmlPolicy' => ['allowedTags' => ['a' => ['href']]]],
        );

        self::assertSame(
            ['htmlPolicy' => ['allowedTags' => ['a' => ['href']]]],
            $result['config'],
        );
        self::assertSame(
            'SERVER_RESTRICTED_HTML_POLICY',
            $result['messages']['warning'][0]['code'],
        );
    }

    public function testConstrainEmptyStringFromServerMeansNoAttributes(): void
    {
        // V Texy 4 znamená '' u tagu „žádné atributy“, ne „všechny“.
        $result = Config::constrain(
            ['htmlPolicy' => ['allowedTags' => ['a' => ['href', 'onclick']]]],
            ['htmlPolicy' => ['allowedTags' => ['a' => '']]],
        );

        self::assertSame(
            ['htmlPolicy' => ['allowedTags' => ['a' => '']]],
            $result['config'],
        );
        self::assertSame(
            'SERVER_RESTRICTED_HTML_POLICY',
            $result['messages']['warning'][0]['code'],
        );
    }

    public function testConstrainServerFalseForTagMeansNoAttributes(): void
    {
        $result = Config::constrain(
            ['htmlPolicy' => ['allowedTags' => ['a' => ['href']]]],
            ['htmlPolicy' => ['allowedTags' => ['a' => false]]],
        );

        self::assertSame(
            ['htmlPolicy' => ['allowedTags' => ['a' => false]]],
            $result['config'],
        );
    }

    public function testConstrainDoesNotWidenClientWithoutAttributes(): void
    {
        // Klient nechce u tagu žádné atributy, server by jich dovolil víc.
        $result = Config::constrain(
            ['htmlPolicy' => ['allowedTags' => ['a' => false]]],
            ['htmlPolicy' => ['allowedTags' => ['a' => ['href']]]],
        );

        self::assertSame(
            ['htmlPolicy' => ['allowedTags' => ['a' => false]]],
            $result['config'],
        );
        self::assertSame([], $result['messages']['warning']);
    }

    public function testConstrainServerTrueKeepsClientAttributes(): void
    {
        $result = Config::constrain(
            ['htmlPolicy' => ['allowedTags' => ['a' => ['href']]]],
            ['htmlPolicy' => ['allowedTags' => ['a' => true]]],
        );

        self::assertSame(
            ['htmlPolicy' => ['allowedTags' => ['a' => ['href']]]],
            $result['config'],
        );
        self::assertSame([], $result['messages']['warning']);
    }

    public function testConstrainClientTrueGetsServerAttributes(): void
    {
        $result = Config::constrain(
            ['htmlPolicy' => ['allowedTags' => ['a' => true]]],
            ['htmlPolicy' => ['allowedTags' => ['a' => ['href']]]],
        );

        self::assertSame(
            ['htmlPolicy' => ['allowedTags' => ['a' => ['href']]]],
            $result['config'],
        );
    }

    public function testConstrainForcesTexyOption(): void
    {
        $result = Config::constrain(
            ['config' => ['typography' => false]],
            ['config' => ['typography' => true]],
        );

        self::assertSame(
            ['config' => ['typography' => true]],
            $result['config'],
        );
        self::assertSame(
            'SERVER_FORCED_CONFIG',
            $result['messages']['warning'][0]['code'],
        );
    }

    public function testConstrainDoesNotAddKeyClientOmitted(): void
    {
        $result = Config::constrain(
            [],
            ['allowedSyntax' => ['phrase/em']],
        );

        self::assertSame([], $result['config']);
    }

    public function testConstrainRejectsUnknownServerKey(): void
    {
        $this->expectException(\InvalidArgumentException::class);

        Config::constrain([], ['neznama' => true]);
    }
}
