<?php

declare(strict_types=1);

namespace Texyla\Tests;

use PHPUnit\Framework\TestCase;
use Texy\Texy;
use Texyla\Config;
use Texyla\Endpoint;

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

        // Raw HTML is not allowed in the default ceiling.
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

    public function testLoadServerConfigRejectsJsonArrayInsteadOfObject(): void
    {
        // "[]" is not "{}": an empty array must not silently mean "no ceiling".
        $dir = $this->makeTempConfigDir('[]');

        try {
            $this->expectException(\RuntimeException::class);

            Config::loadServerConfig($dir);
        } finally {
            $this->removeTempConfigDir($dir);
        }
    }

    public function testLoadServerConfigRejectsServerConfigAsJsonArray(): void
    {
        $dir = $this->makeTempConfigDir('{"serverConfig":[]}');

        try {
            $this->expectException(\RuntimeException::class);

            Config::loadServerConfig($dir);
        } finally {
            $this->removeTempConfigDir($dir);
        }
    }

    public function testLoadServerConfigAcceptsEmptyJsonObject(): void
    {
        $dir = $this->makeTempConfigDir('{}');

        try {
            self::assertSame([], Config::loadServerConfig($dir));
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

    public function testLoadEmoticonsReturnsBundledNativeMap(): void
    {
        // The shipped file copies Texy's native map.
        self::assertSame(
            (new Texy())->config->emoticons,
            Config::loadEmoticons(),
        );
    }

    public function testLoadEmoticonsPrefersApplicationDirectory(): void
    {
        $dir = $this->makeTempConfigDir(
            '{":-)": "★", "08": "●", "007": "▲", "-0": "■", "+1": "◆"}',
            'texyla-emoticons.json',
        );

        try {
            // Keys that PHP does not convert to int are valid.
            self::assertSame(
                [':-)' => '★', '08' => '●', '007' => '▲', '-0' => '■', '+1' => '◆'],
                Config::loadEmoticons($dir),
            );
        } finally {
            $this->removeTempConfigDir($dir);
        }
    }

    public function testLoadEmoticonsFallsBackToBundledFile(): void
    {
        $dir = $this->makeTempConfigDir(null, 'texyla-emoticons.json');

        try {
            self::assertSame(
                (new Texy())->config->emoticons,
                Config::loadEmoticons($dir),
            );
        } finally {
            $this->removeTempConfigDir($dir);
        }
    }

    public function testLoadEmoticonsAcceptsEmptyMap(): void
    {
        $dir = $this->makeTempConfigDir('{}', 'texyla-emoticons.json');

        try {
            self::assertSame([], Config::loadEmoticons($dir));
        } finally {
            $this->removeTempConfigDir($dir);
        }
    }

    /**
     * @return array<string, array{string}>
     */
    public static function invalidEmoticonsProvider(): array
    {
        return [
            'špatný JSON' => ['{ toto není json'],
            'seznam místo objektu' => ['[]'],
            'neprázdný seznam' => ['["🙂"]'],
            'neřetězcová hodnota' => ['{":-)": 42}'],
            'null hodnota' => ['{":-)": null}'],
            'prázdný klíč' => ['{"": "🙂"}'],
            'kanonický klíč 0' => ['{"0": "x"}'],
            'kanonický klíč 123' => ['{"123": "x"}'],
            'kanonický klíč -123' => ['{"-123": "x"}'],
        ];
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('invalidEmoticonsProvider')]
    public function testLoadEmoticonsRejectsInvalidApplicationFile(
        string $contents,
    ): void {
        // An existing but invalid file is an error, never a silent
        // fallback to the native map.
        $dir = $this->makeTempConfigDir($contents, 'texyla-emoticons.json');

        try {
            $this->expectException(\RuntimeException::class);

            Config::loadEmoticons($dir);
        } finally {
            $this->removeTempConfigDir($dir);
        }
    }

    #[\PHPUnit\Framework\Attributes\RunInSeparateProcess]
    #[\PHPUnit\Framework\Attributes\PreserveGlobalState(false)]
    public function testLoadEmoticonsUsesConfigDirConstant(): void
    {
        $dir = $this->makeTempConfigDir(
            '{":-)": "★"}',
            'texyla-emoticons.json',
        );

        define('TEXYLA_CONFIG_DIR', $dir);

        try {
            self::assertSame([':-)' => '★'], Config::loadEmoticons());
        } finally {
            $this->removeTempConfigDir($dir);
        }
    }

    private function makeTempConfigDir(
        ?string $contents,
        string $fileName = 'texyla-security.json',
    ): string {
        $dir = sys_get_temp_dir()
            . DIRECTORY_SEPARATOR
            . 'texyla_config_'
            . bin2hex(random_bytes(6));

        self::assertTrue(mkdir($dir));

        if ($contents !== null) {
            self::assertNotFalse(
                file_put_contents(
                    $dir . DIRECTORY_SEPARATOR . $fileName,
                    $contents,
                ),
            );
        }

        return $dir;
    }

    private function removeTempConfigDir(string $dir): void
    {
        foreach (['texyla-security.json', 'texyla-emoticons.json'] as $name) {
            $file = $dir . DIRECTORY_SEPARATOR . $name;

            if (is_file($file)) {
                unlink($file);
            }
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
        self::assertSame('blog/mention', $config['warnings'][0]['syntax'] ?? null);

        self::assertStringContainsString(
            'ignored for security reasons',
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

    public function testApplyRejectsInvalidAllowedTagNameAndAttributeMap(): void
    {
        $texy = new Texy();
        $messages = Config::apply($texy, [
            'htmlPolicy' => [
                'allowedTags' => [
                    'div><script' => true,
                    'a' => ['href' => 'x'],
                    'span' => ['class'],
                ],
            ],
        ]);

        $codes = array_column($messages['error'], 'code');
        self::assertSame(
            ['INVALID_HTML_POLICY_TAG', 'INVALID_HTML_POLICY_TAG_VALUE'],
            $codes,
        );
        self::assertSame(['span' => ['class']], $texy->htmlPolicy->allowedTags);
    }

    public function testApplyAllowedTagNameLengthLimit(): void
    {
        $texy = new Texy();
        $atLimit = str_repeat('a', 64);

        $ok = Config::apply($texy, [
            'htmlPolicy' => ['allowedTags' => [$atLimit => true]],
        ]);

        self::assertSame([], $ok['error']);
        self::assertSame([$atLimit => true], $texy->htmlPolicy->allowedTags);

        // The same 64-byte ceiling as for generated tag names: an
        // overlong key is refused, like any other invalid tag name.
        $long = Config::apply($texy, [
            'htmlPolicy' => ['allowedTags' => [str_repeat('a', 65) => true]],
        ]);

        self::assertCount(1, $long['error']);
        self::assertSame('INVALID_HTML_POLICY_TAG', $long['error'][0]['code']);
        self::assertSame([], $texy->htmlPolicy->allowedTags);
    }

    public function testConstrainRejectsOverlongServerAllowedTagName(): void
    {
        $this->expectException(\InvalidArgumentException::class);

        Config::constrain([], [
            'htmlPolicy' => ['allowedTags' => [str_repeat('a', 65) => true]],
        ]);
    }

    public function testConstrainRejectsOverlongServerAllowedTagListName(): void
    {
        $this->expectException(\InvalidArgumentException::class);

        Config::constrain([], [
            'htmlPolicy' => ['allowedTags' => [str_repeat('a', 65)]],
        ]);
    }

    public function testApplyHeadingIdPrefixLengthLimit(): void
    {
        $texy = new Texy();

        // The limit counts bytes: 128 two-byte characters are 256 bytes.
        $ok = Config::apply($texy, [
            'config' => ['headingIdPrefix' => str_repeat('ú', 128)],
        ]);

        self::assertSame([], $ok['error']);
        self::assertSame(str_repeat('ú', 128), $texy->config->headingIdPrefix);

        // The prefix is repeated into every generated heading ID, so an
        // overlong one is refused and the previous value stays.
        $long = Config::apply($texy, [
            'config' => ['headingIdPrefix' => str_repeat('a', 257)],
        ]);

        self::assertCount(1, $long['error']);
        self::assertSame('INVALID_TEXY_CONFIG_VALUE', $long['error'][0]['code']);
        self::assertSame('length', $long['error'][0]['params']['reason'] ?? null);
        self::assertSame(str_repeat('ú', 128), $texy->config->headingIdPrefix);
    }

    /**
     * Configuration strings Texy repeats into the output must have a
     * structural length limit, or one huge string inside the request
     * cap multiplies into a far larger response.
     *
     * @return array<string, array{array<string, mixed>, string}>
     */
    public static function repeatedStringLimitProvider(): array
    {
        return [
            'linkBaseUrl' => [
                ['htmlOutput' => ['linkBaseUrl' => '/' . str_repeat('a', 2048)]],
                'INVALID_HTML_OUTPUT_VALUE',
            ],
            'imageBaseUrl' => [
                ['htmlOutput' => ['imageBaseUrl' => '/' . str_repeat('a', 2048)]],
                'INVALID_HTML_OUTPUT_VALUE',
            ],
            'emoticonClass' => [
                ['htmlOutput' => ['emoticonClass' => str_repeat('a', 257)]],
                'INVALID_HTML_OUTPUT_VALUE',
            ],
            'figureClass' => [
                ['htmlOutput' => ['figureClass' => str_repeat('a', 257)]],
                'INVALID_HTML_OUTPUT_VALUE',
            ],
            'textAlignClasses' => [
                ['htmlOutput' => ['textAlignClasses' => ['left' => str_repeat('a', 257)]]],
                'INVALID_HTML_OUTPUT_VALUE',
            ],
            'verticalAlignClasses' => [
                ['htmlOutput' => ['verticalAlignClasses' => ['top' => str_repeat('a', 257)]]],
                'INVALID_HTML_OUTPUT_VALUE',
            ],
            'floatClasses' => [
                ['htmlOutput' => ['floatClasses' => ['left' => str_repeat('a', 257)]]],
                'INVALID_HTML_OUTPUT_VALUE',
            ],
            'horizontalRuleClasses' => [
                ['htmlOutput' => ['horizontalRuleClasses' => ['-' => str_repeat('a', 257)]]],
                'INVALID_HTML_OUTPUT_VALUE',
            ],
            'locale quote' => [
                ['config' => [
                    'locale' => 'xx',
                    'locales' => ['xx' => ['quotes' => [str_repeat('a', 65), '»', '‹', '›']]],
                ]],
                'INVALID_TEXY_CONFIG_VALUE',
            ],
            'oneLetterWords' => [
                ['config' => [
                    'locale' => 'xx',
                    'locales' => ['xx' => [
                        'quotes' => ['«', '»', '‹', '›'],
                        'oneLetterWords' => str_repeat('a', 257),
                    ]],
                ]],
                'INVALID_TEXY_CONFIG_VALUE',
            ],
        ];
    }

    /** @param array<string, mixed> $config */
    #[\PHPUnit\Framework\Attributes\DataProvider('repeatedStringLimitProvider')]
    public function testApplyRejectsOverlongRepeatedStrings(
        array $config,
        string $code,
    ): void {
        $texy = new Texy();
        $messages = Config::apply($texy, $config);

        // A rejected locales map also makes the custom locale invalid,
        // so there may be a second error; the first is the length one.
        self::assertNotEmpty($messages['error']);
        self::assertSame($code, $messages['error'][0]['code']);
    }

    public function testApplyAcceptsRepeatedStringsAtLimit(): void
    {
        $texy = new Texy();
        $messages = Config::apply($texy, [
            'htmlOutput' => [
                'linkBaseUrl' => '/' . str_repeat('a', 2047),
                'emoticonClass' => str_repeat('a', 256),
                'textAlignClasses' => ['left' => str_repeat('b', 256)],
            ],
            'config' => [
                'locale' => 'xx',
                'locales' => ['xx' => [
                    'quotes' => [str_repeat('a', 64), '»', '‹', '›'],
                    'oneLetterWords' => str_repeat('a', 256),
                ]],
            ],
        ]);

        self::assertSame([], $messages['error']);
    }

    public function testApplyRejectsTooManyLocales(): void
    {
        $locales = [];

        for ($i = 0; $i < 65; $i++) {
            $locales['l' . $i] = ['quotes' => ['«', '»', '‹', '›']];
        }

        $texy = new Texy();
        $messages = Config::apply($texy, [
            'config' => ['locale' => 'l0', 'locales' => $locales],
        ]);

        self::assertNotEmpty($messages['error']);
        self::assertSame('INVALID_TEXY_CONFIG_VALUE', $messages['error'][0]['code']);
    }

    public function testEndpointHugeHeadingPrefixDoesNotMultiplyOutput(): void
    {
        // Generating heading IDs needs ext-intl (Texy Helpers::toAscii);
        // CI always installs it.
        if (!extension_loaded('intl')) {
            if (getenv('CI') !== false) {
                self::fail('CI musí mít ext-intl, aby se cvičilo generování id nadpisů.');
            }

            self::markTestSkipped('ext-intl není k dispozici.');
        }

        $endpoint = new Endpoint(serverConfig: []);
        $headings = str_repeat("### Nadpis ###\n\n", 1000);
        $html = $endpoint->render($headings, [
            'allowedSyntax' => ['blocks', 'heading/surrounded'],
            'config' => [
                'headingIds' => true,
                'headingIdPrefix' => str_repeat('a', 100 * 1024),
            ],
        ]);

        // The overlong prefix is refused, so the output stays in the
        // order of the input instead of repeating 100 KiB per heading.
        self::assertLessThan(200 * 1024, strlen($html));
        self::assertStringNotContainsString(str_repeat('a', 1000), $html);
    }

    public function testEndpointHugeQuoteDoesNotMultiplyOutput(): void
    {
        $endpoint = new Endpoint(serverConfig: []);
        $html = $endpoint->render(str_repeat('"text" ', 1000), [
            'allowedSyntax' => ['blocks', 'phrase/quote'],
            'config' => [
                'locale' => 'xx',
                'locales' => ['xx' => [
                    'quotes' => [str_repeat('a', 100 * 1024), '»', '‹', '›'],
                ]],
            ],
        ]);

        self::assertLessThan(200 * 1024, strlen($html));
        self::assertStringNotContainsString(str_repeat('a', 1000), $html);
    }

    public function testConstrainRejectsOverlongServerHeadingIdPrefix(): void
    {
        $this->expectException(\InvalidArgumentException::class);

        Config::constrain([], [
            'config' => ['headingIdPrefix' => str_repeat('a', 257)],
        ]);
    }

    /**
     * @return array<string, array{mixed, bool}>
     */
    public static function hyphenationWordLimitProvider(): array
    {
        return [
            'nula' => [0, true],
            'výchozí' => [20, true],
            'nad bývalou mezí' => [1001, true],
            'horní mez PCRE2' => [65535, true],
            'nad mezí PCRE2' => [65536, false],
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

    public function testConstrainAcceptsServerConfigWithoutArbitraryLimits(): void
    {
        $result = Config::constrain([], [
            'config' => [
                'hyphenationWordLimit' => 5000,
                'headingIdPrefix' => str_repeat('a', 256),
            ],
        ]);

        $config = $result['config']['config'] ?? null;
        self::assertIsArray($config);
        self::assertSame(5000, $config['hyphenationWordLimit'] ?? null);
    }

    public function testConstrainRejectsNegativeServerHyphenationWordLimit(): void
    {
        $this->expectException(\InvalidArgumentException::class);

        Config::constrain([], ['config' => ['hyphenationWordLimit' => -1]]);
    }

    public function testConstrainRejectsServerHyphenationWordLimitAbovePcreLimit(): void
    {
        $this->expectException(\InvalidArgumentException::class);

        Config::constrain([], ['config' => ['hyphenationWordLimit' => 65536]]);
    }

    public function testHyphenationRendersAtPcreBoundary(): void
    {
        $texy = new Texy();
        $messages = Config::apply($texy, [
            'allowedSyntax' => ['blocks'],
            'config' => [
                'hyphenation' => true,
                'hyphenationWordLimit' => 65535,
            ],
        ]);

        self::assertSame([], $messages['error']);

        // A real render with active hyphenation at the PCRE2 boundary:
        // the pattern {65535,} is valid, it just hyphenates no word.
        $html = $texy->toHtml('dlouheslovo a další text');
        self::assertStringContainsString('dlouheslovo', $html);
    }

    public function testBaseIndentBounds(): void
    {
        $texy = new Texy();

        $ok = Config::apply($texy, ['htmlOutput' => ['baseIndent' => 100]]);
        self::assertSame([], $ok['error']);
        self::assertSame(100, $texy->htmlOutput->baseIndent);

        // Above MaxIndent, Texy's indentation no longer grows, and the client
        // value would mean allocating a huge string of tabs at the endpoint.
        $tooBig = Config::apply($texy, ['htmlOutput' => ['baseIndent' => 101]]);
        self::assertCount(1, $tooBig['error']);
        self::assertSame(
            ['reason' => 'range', 'option' => 'baseIndent', 'min' => 0, 'max' => 100],
            $tooBig['error'][0]['params'] ?? null,
        );
        self::assertSame(100, $texy->htmlOutput->baseIndent);
    }

    public function testLineWrapSafeIntegerBounds(): void
    {
        $texy = new Texy();
        $maxSafe = 9007199254740991;

        $ok = Config::apply($texy, ['htmlOutput' => ['lineWrap' => $maxSafe]]);
        self::assertSame([], $ok['error']);
        self::assertSame($maxSafe, $texy->htmlOutput->lineWrap);

        // Above the safe integer, JS does not represent the value exactly;
        // PHP and JS must accept the same set of numbers.
        $tooBig = Config::apply($texy, ['htmlOutput' => ['lineWrap' => $maxSafe + 1]]);
        self::assertCount(1, $tooBig['error']);
        self::assertSame($maxSafe, $texy->htmlOutput->lineWrap);
    }

    public function testConstrainRejectsNonBooleanServerConfigValue(): void
    {
        $this->expectException(\InvalidArgumentException::class);

        // The number 0 is not a boolean – just as strictly as on the client.
        Config::constrain([], ['config' => ['typography' => 0]]);
    }

    public function testConstrainRejectsUnknownServerLocale(): void
    {
        $this->expectException(\InvalidArgumentException::class);

        Config::constrain([], ['config' => ['locale' => 'xx']]);
    }

    public function testConstrainRejectsInvalidServerHtmlPolicyEvenWhenClientOmitsIt(): void
    {
        $this->expectException(\InvalidArgumentException::class);

        Config::constrain(
            [],
            ['htmlPolicy' => ['allowedClasses' => 'yes']],
        );
    }

    public function testConstrainRejectsInvalidServerHtmlPolicyWhenClientSendsInvalidShape(): void
    {
        $this->expectException(\InvalidArgumentException::class);

        Config::constrain(
            ['htmlPolicy' => 'nope'],
            ['htmlPolicy' => ['allowedTags' => 42]],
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
        // In Texy 4, '' for a tag means "no attributes", not "all".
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
        // The client wants no attributes on the tag; the server would allow more.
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

    public function testConstrainForcesTexyOptionWhenClientOmitsConfig(): void
    {
        $result = Config::constrain(
            [],
            ['config' => ['typography' => true]],
        );

        self::assertSame(
            ['config' => ['typography' => true]],
            $result['config'],
        );
        self::assertSame([], $result['messages']['error']);
        self::assertSame([], $result['messages']['warning']);
    }

    public function testConstrainForcesTexyOptionWhenClientConfigInvalid(): void
    {
        $result = Config::constrain(
            ['config' => 'bogus'],
            ['config' => ['typography' => true]],
        );

        self::assertSame(
            ['config' => ['typography' => true]],
            $result['config'],
        );
        self::assertCount(1, $result['messages']['error']);
        self::assertSame(
            'INVALID_TEXY_CONFIG',
            $result['messages']['error'][0]['code'],
        );
    }

    public function testConstrainRejectsEmptyListConfigWithServerConfig(): void
    {
        // `[]` is not an object: the server values are still enforced,
        // but the invalid client shape is reported, not silently repaired.
        $result = Config::constrain(
            ['config' => []],
            ['config' => ['typography' => true]],
        );

        self::assertSame(
            ['config' => ['typography' => true]],
            $result['config'],
        );
        self::assertCount(1, $result['messages']['error']);
        self::assertSame(
            'INVALID_TEXY_CONFIG',
            $result['messages']['error'][0]['code'],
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

    public function testApplyUnknownSyntaxWarningHasParams(): void
    {
        $messages = Config::apply(new Texy(), ['allowedSyntax' => ['nope']]);

        self::assertSame('UNKNOWN_SYNTAX', $messages['warning'][0]['code']);
        self::assertSame(
            ['syntax' => 'nope'],
            $messages['warning'][0]['params'] ?? null,
        );
    }

    public function testApplyUnknownOptionWarningHasParams(): void
    {
        $messages = Config::apply(new Texy(), ['bogus' => 1]);

        self::assertSame(
            ['option' => 'bogus'],
            $messages['warning'][0]['params'] ?? null,
        );
    }

    /**
     * @return array<string, array{array<string, mixed>, array<string, int|string>}>
     */
    public static function configValueParamsProvider(): array
    {
        return [
            'boolean' => [
                ['typography' => 'ano'],
                ['reason' => 'boolean', 'option' => 'typography'],
            ],
            'string' => [
                ['headingIdPrefix' => 5],
                ['reason' => 'string', 'option' => 'headingIdPrefix'],
            ],
            'locale' => [
                ['locale' => 'xx'],
                ['reason' => 'locale', 'locales' => implode(', ', array_keys((new Texy())->config->locales))],
            ],
            'range hyphenationWordLimit' => [
                ['hyphenationWordLimit' => -1],
                ['reason' => 'range', 'option' => 'hyphenationWordLimit', 'min' => 0, 'max' => 65535],
            ],
            'range headingTop' => [
                ['headingTop' => 9],
                ['reason' => 'range', 'option' => 'headingTop', 'min' => 1, 'max' => 6],
            ],

        ];
    }

    /**
     * @param array<string, mixed> $config
     * @param array<string, int|string> $expected
     */
    #[\PHPUnit\Framework\Attributes\DataProvider('configValueParamsProvider')]
    public function testApplyInvalidConfigValueHasReasonParams(
        array $config,
        array $expected,
    ): void {
        $messages = Config::apply(new Texy(), ['config' => $config]);

        self::assertCount(1, $messages['error']);
        self::assertSame(
            'INVALID_TEXY_CONFIG_VALUE',
            $messages['error'][0]['code'],
        );
        self::assertSame($expected, $messages['error'][0]['params'] ?? null);
    }

    public function testApplyHtmlPolicyErrorsHaveParams(): void
    {
        $value = Config::apply(new Texy(), [
            'htmlPolicy' => ['allowedClasses' => 5],
        ]);
        self::assertSame(
            ['reason' => 'bool_or_array', 'option' => 'allowedClasses'],
            $value['error'][0]['params'] ?? null,
        );

        $tag = Config::apply(new Texy(), [
            'htmlPolicy' => ['allowedTags' => ['a' => 5]],
        ]);
        self::assertSame(['tag' => 'a'], $tag['error'][0]['params'] ?? null);

        $attribute = Config::apply(new Texy(), [
            'htmlPolicy' => ['allowedTags' => ['a' => [1]]],
        ]);
        self::assertSame(
            ['tag' => 'a'],
            $attribute['error'][0]['params'] ?? null,
        );
    }

    public function testApplyMessageWithoutVariablePartHasNoParams(): void
    {
        $messages = Config::apply(new Texy(), ['allowedSyntax' => 'x']);

        self::assertSame(
            'INVALID_ALLOWED_SYNTAX',
            $messages['error'][0]['code'],
        );
        self::assertArrayNotHasKey('params', $messages['error'][0]);
    }

    public function testConstrainWarningsHaveParams(): void
    {
        $syntax = Config::constrain(
            ['allowedSyntax' => ['phrase/strong', 'phrase/em']],
            ['allowedSyntax' => ['phrase/strong']],
        );
        self::assertSame(
            ['syntax' => 'phrase/em'],
            $syntax['messages']['warning'][0]['params'] ?? null,
        );

        $forced = Config::constrain(
            ['config' => ['locale' => 'en']],
            ['config' => ['locale' => 'cs']],
        );
        self::assertSame(
            ['option' => 'locale'],
            $forced['messages']['warning'][0]['params'] ?? null,
        );

        $policy = Config::constrain(
            ['htmlPolicy' => ['allowedClasses' => true]],
            ['htmlPolicy' => ['allowedClasses' => ['a']]],
        );
        self::assertSame(
            ['option' => 'allowedClasses'],
            $policy['messages']['warning'][0]['params'] ?? null,
        );
    }

    public function testConstrainTagNamesAreCaseInsensitive(): void
    {
        $result = Config::constrain(
            ['htmlPolicy' => ['allowedTags' => ['A' => ['href']]]],
            ['htmlPolicy' => ['allowedTags' => ['a' => ['href']]]],
        );

        // Neither Texy nor HTML distinguishes tag case; the client's spelling
        // stays and no unnecessary warning arises.
        self::assertSame(
            ['htmlPolicy' => ['allowedTags' => ['A' => ['href']]]],
            $result['config'],
        );
        self::assertSame([], $result['messages']['warning']);
    }

    public function testConstrainServerTagInOtherCaseStillApplies(): void
    {
        $result = Config::constrain(
            ['htmlPolicy' => ['allowedTags' => ['a' => ['HREF']]]],
            ['htmlPolicy' => ['allowedTags' => ['A' => ['href', 'title']]]],
        );

        self::assertSame(
            ['htmlPolicy' => ['allowedTags' => ['a' => ['HREF']]]],
            $result['config'],
        );
        self::assertSame([], $result['messages']['warning']);
    }

    public function testConstrainAttributeNamesAreCaseInsensitive(): void
    {
        $result = Config::constrain(
            ['htmlPolicy' => ['allowedTags' => ['a' => ['href', 'onclick']]]],
            ['htmlPolicy' => ['allowedTags' => ['a' => ['HREF']]]],
        );

        self::assertSame(
            ['htmlPolicy' => ['allowedTags' => ['a' => ['href']]]],
            $result['config'],
        );
        self::assertCount(1, $result['messages']['warning']);
    }

    public function testConstrainRemovesTagMissingFromServerInAnyCase(): void
    {
        $result = Config::constrain(
            ['htmlPolicy' => ['allowedTags' => ['SCRIPT' => [], 'a' => ['href']]]],
            ['htmlPolicy' => ['allowedTags' => ['a' => ['href']]]],
        );

        self::assertSame(
            ['htmlPolicy' => ['allowedTags' => ['a' => ['href']]]],
            $result['config'],
        );
        self::assertCount(1, $result['messages']['warning']);
    }

    public function testConstrainDuplicateTagKeysFollowTexyRule(): void
    {
        // Texy preferentially takes the key written in exact lowercase: 'a'.
        $result = Config::constrain(
            ['htmlPolicy' => ['allowedTags' => ['A' => ['onclick'], 'a' => ['href']]]],
            ['htmlPolicy' => ['allowedTags' => ['a' => ['href']]]],
        );

        self::assertSame(
            ['htmlPolicy' => ['allowedTags' => ['a' => ['href']]]],
            $result['config'],
        );
    }

    public function testConstrainClassNamesStayCaseSensitive(): void
    {
        $result = Config::constrain(
            ['htmlPolicy' => ['allowedClasses' => ['Foo']]],
            ['htmlPolicy' => ['allowedClasses' => ['foo']]],
        );

        self::assertSame(
            ['htmlPolicy' => ['allowedClasses' => []]],
            $result['config'],
        );
    }

    /**
     * The host's custom syntax that is not in the client configuration
     * must remain disabled after apply(): Texy treats a missing key as
     * allowed syntax, so the instance keys must not be discarded.
     */
    public function testApplyKeepsCustomSyntaxesDisabled(): void
    {
        $texy = new Texy();
        $texy->allowedSyntax['custom/thing'] = false;
        $texy->allowedSyntax['custom/other'] = true;

        $messages = Config::apply($texy, [
            'allowedSyntax' => ['phrase/strong'],
        ]);

        self::assertSame([], $messages['error']);
        self::assertSame(
            ['custom/thing' => false, 'custom/other' => false],
            array_intersect_key(
                $texy->allowedSyntax,
                ['custom/thing' => true, 'custom/other' => true],
            ),
        );
        self::assertTrue($texy->allowedSyntax['phrase/strong']);
    }

    /**
     * The ceiling has the same shape as the instance configuration, so it
     * also accepts Texy's native shapes: a list element and the global '*' key.
     */
    public function testConstrainAcceptsNativeAllowedTagsCap(): void
    {
        $result = Config::constrain(
            ['htmlPolicy' => ['allowedTags' => [
                'strong' => ['title', 'onclick'],
                'em' => [],
            ]]],
            ['htmlPolicy' => ['allowedTags' => [
                'strong',
                'em',
                '*' => ['title'],
            ]]],
        );

        self::assertSame(
            ['htmlPolicy' => ['allowedTags' => [
                'strong' => ['title'],
                'em' => [],
            ]]],
            $result['config'],
        );
        self::assertCount(1, $result['messages']['warning']);
    }

    /**
     * A valid htmlPolicy:{} must not turn the ceiling into an empty array [],
     * which apply() rejects; without a real restriction it is not written back.
     */
    public function testEmptyHtmlPolicyWithDefaultCapIsAccepted(): void
    {
        $htmlPolicy = new \stdClass();
        $result = Config::constrain(
            ['htmlPolicy' => $htmlPolicy],
            Config::loadServerConfig(),
        );

        self::assertSame($htmlPolicy, $result['config']['htmlPolicy']);
        self::assertSame([], $result['messages']['error']);
        self::assertSame([], $result['messages']['warning']);

        $messages = Config::apply(new Texy(), $result['config']);
        self::assertSame([], $messages['error']);
    }
    public function testConstrainRestrictsHtmlOutputBaseUrlScheme(): void
    {
        $result = Config::constrain(
            [
                'urlPolicy' => [
                    'linkSchemes' => ['https'],
                    'imageSchemes' => ['https'],
                ],
                'htmlOutput' => [
                    'linkBaseUrl' => 'javascript:alert(1)//',
                    'imageBaseUrl' => 'data:text/html;base64,x',
                ],
            ],
            Config::loadServerConfig(),
        );

        self::assertSame(
            ['linkBaseUrl' => null, 'imageBaseUrl' => null],
            $result['config']['htmlOutput'],
        );
        self::assertSame(
            ['SERVER_RESTRICTED_HTML_OUTPUT', 'SERVER_RESTRICTED_HTML_OUTPUT'],
            array_column($result['messages']['warning'], 'code'),
        );

        $texy = new Texy();
        Config::apply($texy, $result['config']);
        self::assertNull($texy->htmlOutput->linkBaseUrl);
        self::assertNull($texy->htmlOutput->imageBaseUrl);
    }

    public function testConstrainKeepsAllowedHtmlOutputBaseUrls(): void
    {
        $htmlOutput = [
            'linkBaseUrl' => 'https://example.com/',
            'imageBaseUrl' => '/images/',
        ];
        $result = Config::constrain(
            [
                'urlPolicy' => [
                    'linkSchemes' => ['https'],
                    'imageSchemes' => ['https'],
                ],
                'htmlOutput' => $htmlOutput,
            ],
            Config::loadServerConfig(),
        );

        self::assertSame($htmlOutput, $result['config']['htmlOutput']);
        self::assertSame([], $result['messages']['warning']);
    }

    public function testConstrainRestrictsActiveHtmlOutputTags(): void
    {
        $result = Config::constrain(
            [
                'htmlPolicy' => ['allowedTags' => false],
                'htmlOutput' => [
                    'phraseTags' => ['strong' => 'script', 'emphasis' => 'b'],
                    'figureTag' => 'style',
                    'imageParagraphTag' => 'iframe',
                ],
            ],
            Config::loadServerConfig(),
        );

        self::assertSame(
            [
                'phraseTags' => ['strong' => 'strong', 'emphasis' => 'b'],
                'figureTag' => 'figure',
                'imageParagraphTag' => 'div',
            ],
            $result['config']['htmlOutput'],
        );
        self::assertCount(3, $result['messages']['warning']);

        $texy = new Texy();
        $texy->allowedSyntax = ['phrase/strong' => true];
        Config::apply($texy, $result['config']);
        $texy->allowedSyntax = ['phrase/strong' => true];
        self::assertStringContainsString(
            '<strong>alert(1)</strong>',
            $texy->toHtml('**alert(1)**'),
        );
    }

    public function testConstrainHtmlOutputTagAllowlistIsAbsolute(): void
    {
        // Even a cap and client that both allow script as raw HTML do
        // not make it a generated tag; benign tags pass.
        $result = Config::constrain(
            [
                'htmlPolicy' => ['allowedTags' => ['script' => []]],
                'htmlOutput' => [
                    'phraseTags' => ['strong' => 'script', 'code' => 'kbd'],
                    'figureTag' => 'aside',
                    'imageParagraphTag' => 'section',
                ],
            ],
            ['htmlPolicy' => ['allowedTags' => ['script' => []]]],
        );

        self::assertSame(
            [
                'phraseTags' => ['strong' => 'strong', 'code' => 'kbd'],
                'figureTag' => 'aside',
                'imageParagraphTag' => 'section',
            ],
            $result['config']['htmlOutput'],
        );
        self::assertCount(1, $result['messages']['warning']);
    }

    public function testConstrainRestrictsGeneratedClassesByCap(): void
    {
        $htmlOutput = [
            'emoticonClass' => 'smajlik',
            'figureClass' => 'obrazek',
            'textAlignClasses' => ['left' => 'vlevo'],
        ];

        // The shipped cap forbids classes: generated ones are removed.
        $result = Config::constrain(
            ['htmlOutput' => $htmlOutput],
            Config::loadServerConfig(),
        );
        self::assertSame(
            [
                'emoticonClass' => null,
                'figureClass' => null,
                'textAlignClasses' => ['left' => null],
            ],
            $result['config']['htmlOutput'],
        );
        self::assertCount(3, $result['messages']['warning']);

        // A cap that allows classes (the demo admin ceiling) keeps them,
        // and a cap that does not name allowedClasses does not restrict.
        foreach ([
            ['htmlPolicy' => ['allowedClasses' => true]],
            [],
        ] as $cap) {
            $result = Config::constrain(['htmlOutput' => $htmlOutput], $cap);
            self::assertSame($htmlOutput, $result['config']['htmlOutput']);
            self::assertSame([], $result['messages']['warning']);
        }

        // A list cap keeps only the listed classes.
        $result = Config::constrain(
            ['htmlOutput' => $htmlOutput],
            ['htmlPolicy' => ['allowedClasses' => ['smajlik']]],
        );
        self::assertSame(
            [
                'emoticonClass' => 'smajlik',
                'figureClass' => null,
                'textAlignClasses' => ['left' => null],
            ],
            $result['config']['htmlOutput'],
        );
    }

    public function testConstrainRestrictsProtocolRelativeBaseUrl(): void
    {
        $result = Config::constrain(
            [
                'urlPolicy' => ['linkSchemes' => ['http', 'https']],
                'htmlOutput' => ['linkBaseUrl' => '//evil.example/'],
            ],
            Config::loadServerConfig(),
        );

        self::assertSame(
            ['linkBaseUrl' => null],
            $result['config']['htmlOutput'],
        );
        self::assertCount(1, $result['messages']['warning']);
    }

}
