<?php

declare(strict_types=1);

namespace Texyla\Tests;

use PHPUnit\Framework\TestCase;
use Texy\Texy;
use Texyla\Config;
use Texyla\Endpoint;

/**
 * The demo profiles promise only what their preview can deliver:
 * styled text only in admin (the shipped ceiling forbids inline
 * styles, so in forum and lite the button would be dead),
 * emoticons everywhere, and a comment-style lite profile without
 * code, headings or a link button. Admin is the full profile –
 * every syntax the shipped ceiling allows, plus CSS classes and
 * inline styles – and its preview runs through the demo admin
 * endpoint with the demo ceiling in demo/config/, which differs
 * from the shipped ceiling only in allowedClasses/allowedStyles.
 * Forum and lite stay within the shipped ceiling, so a plain
 * preview of any profile raises no ceiling warning, and every
 * button a profile shows renders its syntax.
 */
final class DemoProfilesTest extends TestCase
{
    /**
     * @return array<string, array<string, mixed>>
     */
    private function profiles(): array
    {
        $profiles = require __DIR__ . '/../../demo/demoTexyProfiles.php';

        self::assertIsArray($profiles);

        /** @var array<string, array<string, mixed>> $profiles */
        return $profiles;
    }

    /**
     * @param array<string, mixed> $profile
     *
     * @return list<string>
     */
    private function syntaxes(array $profile): array
    {
        $syntaxes = $profile['allowedSyntax'] ?? [];

        self::assertIsArray($syntaxes);

        /** @var list<string> $syntaxes */
        return $syntaxes;
    }

    /**
     * The configuration the demo page actually sends: the cleaner
     * disables everything, the profile enables its part, and the
     * result is extracted from the Texy instance.
     *
     * @return array<string, mixed>
     */
    private function demoConfig(string $name): array
    {
        $cleaner = require __DIR__ . '/../../demo/demoTexyCleaner.php';
        self::assertIsArray($cleaner);

        $texy = new Texy();
        /** @var array<string, mixed> $cleaner */
        Config::apply($texy, $cleaner);
        Config::apply($texy, $this->profiles()[$name]);

        $config = Config::extract($texy);
        unset($config['warnings']);

        return $config;
    }

    /**
     * The server ceiling the demo page actually previews a profile
     * under: the demo ceiling for admin, the shipped one otherwise.
     *
     * @return array<string, mixed>
     */
    private function demoCap(string $name): array
    {
        return $name === 'admin'
            ? Config::loadServerConfig(__DIR__ . '/../../demo/config')
            : Config::loadServerConfig();
    }

    private function demoEndpoint(string $name): Endpoint
    {
        return new Endpoint(serverConfig: $this->demoCap($name));
    }

    public function testOnlyAdminEnablesStyledText(): void
    {
        foreach ($this->profiles() as $name => $profile) {
            if ($name === 'admin') {
                self::assertContains('phrase/span', $this->syntaxes($profile));
            } else {
                self::assertNotContains(
                    'phrase/span',
                    $this->syntaxes($profile),
                    "Profile {$name} must not enable phrase/span.",
                );
            }
        }
    }

    public function testAdminIsTheFullProfile(): void
    {
        $admin = $this->profiles()['admin'];
        $shipped = Config::loadServerConfig();

        // Every syntax the shipped ceiling allows, nothing beyond it
        // (raw HTML and script stay out even for admin).
        $capSyntax = $shipped['allowedSyntax'] ?? [];
        self::assertIsArray($capSyntax);
        $adminSyntax = $this->syntaxes($admin);
        sort($capSyntax);
        sort($adminSyntax);
        self::assertSame($capSyntax, $adminSyntax);

        self::assertSame(
            [
                'allowedTags' => false,
                'allowedClasses' => true,
                'allowedStyles' => true,
            ],
            $admin['htmlPolicy'] ?? null,
        );
    }

    public function testDemoCeilingDiffersFromShippedOnlyInClassesAndStyles(): void
    {
        $demo = Config::loadServerConfig(__DIR__ . '/../../demo/config');
        $shipped = Config::loadServerConfig();

        self::assertSame($shipped['allowedSyntax'], $demo['allowedSyntax']);
        self::assertSame($shipped['urlPolicy'], $demo['urlPolicy']);
        self::assertSame(
            [
                'allowedTags' => false,
                'allowedClasses' => true,
                'allowedStyles' => true,
            ],
            $demo['htmlPolicy'],
        );
        // The shipped ceiling itself is not weakened.
        self::assertSame(
            [
                'allowedTags' => false,
                'allowedClasses' => false,
                'allowedStyles' => false,
            ],
            $shipped['htmlPolicy'],
        );
    }

    public function testAdminClassAndStyleRenderThroughDemoCeiling(): void
    {
        $endpoint = $this->demoEndpoint('admin');
        $config = $this->demoConfig('admin');

        self::assertStringContainsString(
            '<div class="mine">',
            $endpoint->render("/--div .[mine]\nText\n\\--", $config),
        );
        self::assertStringContainsString(
            '<span style="color:red">styled</span>',
            $endpoint->render('"styled .{color:red}"', $config),
        );

        // Under the shipped ceiling the same profile is narrowed and
        // the narrowing is reported, not silent – that is why the
        // demo admin preview has its own endpoint.
        $constrained = Config::constrain($config, Config::loadServerConfig());
        $codes = array_column($constrained['messages']['warning'], 'code');
        self::assertContains('SERVER_RESTRICTED_HTML_POLICY', $codes);
        self::assertStringNotContainsString(
            'class="mine"',
            (new Endpoint())->render("/--div .[mine]\nText\n\\--", $config),
        );
    }

    public function testDemoPageWiresAdminToItsOwnEndpoint(): void
    {
        $page = file_get_contents(__DIR__ . '/../../public/texyla/index.php');
        self::assertIsString($page);
        self::assertStringContainsString('demo-admin-endpoint.php', $page);
        self::assertStringContainsString(
            "\$name === 'admin' ? \$adminEndpoint : \$endpoint",
            $page,
        );

        $endpoint = file_get_contents(
            __DIR__ . '/../../public/texyla/demo-admin-endpoint.php',
        );
        self::assertIsString($endpoint);
        self::assertStringContainsString(
            "define('TEXYLA_CONFIG_DIR', __DIR__ . '/../../demo/config')",
            $endpoint,
        );
        // Endpoint::handle() refuses to run without the body limit.
        self::assertStringContainsString('TEXYLA_MAX_REQUEST_SIZE', $endpoint);
    }

    public function testForumAndLiteClassesStayRestrictedWithWarning(): void
    {
        foreach (['forum', 'lite'] as $name) {
            $config = $this->demoConfig($name);
            // A tampered client promising classes the profile does
            // not: the shipped ceiling strips them and warns.
            $htmlPolicy = $config['htmlPolicy'] ?? [];
            self::assertIsArray($htmlPolicy);
            $htmlPolicy['allowedClasses'] = true;
            $config['htmlPolicy'] = $htmlPolicy;
            $syntax = $config['allowedSyntax'] ?? [];
            self::assertIsArray($syntax);
            $syntax[] = 'block/div';
            $config['allowedSyntax'] = $syntax;

            $constrained = Config::constrain($config, Config::loadServerConfig());
            $codes = array_column($constrained['messages']['warning'], 'code');
            self::assertContains(
                'SERVER_RESTRICTED_HTML_POLICY',
                $codes,
                "Profile {$name} must warn when the ceiling strips classes.",
            );
            self::assertStringNotContainsString(
                'class="mine"',
                $this->demoEndpoint($name)->render(
                    "/--div .[mine]\nText\n\\--",
                    $config,
                ),
            );
        }
    }

    public function testEmoticonsEnabledInEveryProfile(): void
    {
        foreach ($this->profiles() as $name => $profile) {
            self::assertContains(
                'emoticon',
                $this->syntaxes($profile),
                "Profile {$name} must enable emoticons.",
            );
        }
    }

    public function testLiteIsCommentStyleOnly(): void
    {
        $lite = $this->syntaxes($this->profiles()['lite']);

        foreach (['phrase/strong', 'phrase/em', 'blockquote', 'list', 'list/decimal', 'list/roman', 'list/alpha', 'list/definition', 'link/url', 'emoticon'] as $expected) {
            self::assertContains($expected, $lite);
        }

        foreach (['phrase/code', 'fenced-code', 'block/code', 'heading/surrounded', 'heading/underlined', 'phrase/link', 'image', 'table'] as $forbidden) {
            self::assertNotContains($forbidden, $lite);
        }
    }

    public function testForumHasHeadingsCodeImageAndTable(): void
    {
        $forum = $this->profiles()['forum'];
        $syntaxes = $this->syntaxes($forum);

        foreach (['heading/surrounded', 'heading/underlined', 'phrase/link', 'phrase/code', 'block/code', 'fenced-code', 'image', 'table'] as $expected) {
            self::assertContains($expected, $syntaxes);
        }

        $config = $forum['config'] ?? [];
        self::assertIsArray($config);
        self::assertSame(2, $config['headingTop'] ?? null);
    }

    public function testEmoticonRendersThroughDemoEndpoint(): void
    {
        foreach ($this->profiles() as $name => $profile) {
            // The profile's own demo ceiling; null emoticons = the
            // shipped texyla-emoticons.json (the demo config dir has
            // no emoticon file, so the shipped map applies there too).
            $html = $this->demoEndpoint($name)->render('Ahoj :-)', $profile);

            self::assertStringContainsString(
                '🙂',
                $html,
                "Profile {$name} must render the emoticon.",
            );
            self::assertStringNotContainsString(':-)', $html);
        }
    }

    public function testProfilesRaiseNoHtmlPolicyWarningUnderTheirCeiling(): void
    {
        foreach (array_keys($this->profiles()) as $name) {
            $constrained = Config::constrain(
                $this->demoConfig($name),
                $this->demoCap($name),
            );
            $codes = array_column($constrained['messages']['warning'], 'code');

            self::assertNotContains(
                'SERVER_RESTRICTED_HTML_POLICY',
                $codes,
                "Profile {$name} must not promise a broader htmlPolicy than its ceiling.",
            );
            self::assertSame([], $constrained['messages']['error']);
        }
    }

    public function testForumCodeBlockRenders(): void
    {
        $html = $this->demoEndpoint('forum')->render(
            "/--code php\necho 1;\n\\--",
            $this->demoConfig('forum'),
        );

        self::assertStringContainsString('<pre', $html);
        self::assertStringContainsString('echo 1;', $html);
        self::assertStringNotContainsString('/--code', $html);
    }

    /**
     * Every button the toolbar shows for a profile must render the
     * syntax it inserts. The available set is derived from
     * toolbar.json the same way the editor derives it (enabled and
     * every listed syntax allowed), so a button whose syntax needs
     * a base syntax the profile lacks – like the link button
     * without phrase/span – is not promised here either.
     */
    public function testEveryPromisedButtonRendersItsSyntax(): void
    {
        $toolbarJson = file_get_contents(__DIR__ . '/../../Texyla/config/toolbar.json');
        self::assertIsString($toolbarJson);
        $toolbar = json_decode($toolbarJson, true, flags: JSON_THROW_ON_ERROR);
        self::assertIsArray($toolbar);
        $buttons = $toolbar['buttons'] ?? null;
        self::assertIsArray($buttons);

        // Button id => [inserted sample, expected HTML fragment].
        // Decimal and roman lists need two items before Texy
        // recognizes them; a single numbered line stays a paragraph.
        $samples = [
            'h1' => ["Nadpis\n###", '<h'],
            'h2' => ["Nadpis\n***", '<h'],
            'h3' => ["Nadpis\n===", '<h'],
            'h4' => ["Nadpis\n---", '<h'],
            'bold' => ['**text**', '<strong>text</strong>'],
            'italic' => ['//text//', '<em>text</em>'],
            'list-bullet' => ['- item', '<ul>'],
            'list-decimal' => ["1. one\n2. two", '<ol>'],
            'list-roman' => ["I. one\nII. two", 'upper-roman'],
            'list-alpha' => ['a) item', 'lower-alpha'],
            'list-definition' => ["term:\n  - definition", '<dl>'],
            'quicklink' => ['text:[https://example.com]', '<a href="https://example.com">text</a>'],
            'wikilink' => ['[text | https://example.com]', '<a href="https://example.com">text</a>'],
            'markdown-link' => ['[text](https://example.com)', '<a href="https://example.com">text</a>'],
            'image' => ['[* https://example.com/x.png *]', '<img'],
            'image-reference' => ["[* ref *]\n\n[* ref *]: https://example.com/x.png", '<img'],
            'table' => ["| A | B |\n| 1 | 2 |", '<table>'],
            'block-div' => ["/--div .[box]\ncontent\n\\--", '<div'],
            'bold-italic' => ['***text***', '<strong><em>text</em></strong>'],
            'inserted' => ['++text++', '<ins>text</ins>'],
            'deleted' => ['--text--', '<del>text</del>'],
            'span' => ['"text .{color:red}"', '<span style="color:red">text</span>'],
            'inline-quote' => ['>>text<<', '<q>text</q>'],
            'notexy' => ["''**text**''", '**text**'],
            'link' => ['"text":https://example.com', '<a href="https://example.com">text</a>'],
            'reference-link' => ["\"text\":[ref]\n\n[ref]: https://example.com", '<a href="https://example.com">text</a>'],
            'blockquote' => ['> text', '<blockquote>'],
            'block-text' => ["/--text\ncontent\n\\--", 'content'],
            'block-comment' => ["/--comment\ncontent\n\\--", ''],
            'block-code' => ["/--code php\necho 1;\n\\--", '<pre'],
            'fenced-code' => ["```php\necho 1;\n```", '<pre'],
            'inline-code' => ['`code`', '<code>code</code>'],
            'superscript' => ['^^text^^', '<sup>text</sup>'],
            'subscript' => ['__text__', '<sub>text</sub>'],
            'acronym' => ['"ABC"((title))', '<abbr'],
            'horizline' => ["a\n\n---\n\nb", '<hr>'],
            'heading-surrounded' => ['####### Nadpis', '<h'],
        ];

        foreach (array_keys($this->profiles()) as $name) {
            $endpoint = $this->demoEndpoint($name);
            $config = $this->demoConfig($name);
            $allowed = $config['allowedSyntax'] ?? [];
            self::assertIsArray($allowed);
            $allowed = array_filter($allowed, is_string(...));

            foreach ($buttons as $button) {
                self::assertIsArray($button);
                if (($button['enabled'] ?? false) !== true) {
                    continue;
                }
                $syntax = $button['syntax'] ?? [];
                self::assertIsArray($syntax);
                $syntax = array_filter($syntax, is_string(...));
                if (array_diff($syntax, $allowed) !== []) {
                    continue;
                }

                $id = $button['id'] ?? null;
                self::assertIsString($id);
                self::assertArrayHasKey(
                    $id,
                    $samples,
                    "No render sample for button {$id} promised by profile {$name}.",
                );
                [$sample, $expected] = $samples[$id];
                $html = $endpoint->render($sample, $config);

                if ($expected === '') {
                    self::assertSame('', trim($html), "Button {$id} in profile {$name}.");
                } else {
                    self::assertStringContainsString(
                        $expected,
                        $html,
                        "Button {$id} in profile {$name} must render its syntax.",
                    );
                }
            }

            // Non-button syntaxes every profile promises.
            self::assertStringContainsString(
                '<a href="https://example.com">',
                $endpoint->render('https://example.com', $config),
                "Profile {$name} must autolink a bare URL.",
            );
            self::assertStringContainsString(
                'mailto:',
                $endpoint->render('a@example.com', $config),
                "Profile {$name} must autolink an email.",
            );
        }
    }

    public function testDemoTextFitsByteCounterLimit(): void
    {
        $text = file_get_contents(__DIR__ . '/../../demo/demo.txt');

        self::assertIsString($text);
        // The demo counter limit is 65535 B (a classic MySQL TEXT
        // column); the demo text stays far below it.
        self::assertLessThan(65535, strlen($text));
        $page = file_get_contents(__DIR__ . '/../../public/texyla/index.php');
        self::assertIsString($page);
        self::assertStringContainsString('maxBytes: 65535', $page);
        self::assertStringContainsString(':-)', $text);
    }

    /**
     * The shared demo text must render as promised in every
     * profile: no ceiling warnings, Czech typography actually
     * applied, the multi-word link label linked in forum and
     * admin (Markdown syntax, no phrase/span needed), and the
     * text block rendered in admin. Syntax a profile does not
     * enable stays literal there, which is the limitation the
     * demo shows; broken syntax that renders wrong everywhere,
     * like the quoted quicklink the text used to carry, must
     * not come back.
     */
    public function testDemoTextRendersInEveryProfileWithoutWarnings(): void
    {
        $text = file_get_contents(__DIR__ . '/../../demo/demo.txt');
        self::assertIsString($text);
        self::assertStringNotContainsString('"Texy oficiálně":[', $text);

        foreach (array_keys($this->profiles()) as $name) {
            $endpoint = $this->demoEndpoint($name);
            $config = $this->demoConfig($name);
            $constrained = Config::constrain($config, $this->demoCap($name));

            self::assertSame(
                [],
                $constrained['messages']['error'],
                "Profile {$name} must raise no error for the demo text.",
            );
            self::assertSame(
                [],
                $constrained['messages']['warning'],
                "Profile {$name} must raise no warning for the demo text.",
            );

            $html = $endpoint->render($text, $config);

            self::assertStringContainsString(
                '„české uvozovky“',
                $html,
                "Profile {$name} must apply Czech typography.",
            );
            self::assertStringContainsString('🙂', $html);
            self::assertStringNotContainsString('<dt>Tabulka</dt>', $html);

            if ($name === 'lite') {
                // No link button syntax in lite: the label stays
                // literal and only the bare URL links.
                self::assertStringNotContainsString('>Texy oficiálně</a>', $html);
            } else {
                self::assertStringContainsString(
                    '<a href="https://texy.info">Texy oficiálně</a>',
                    $html,
                    "Profile {$name} must link the multi-word label.",
                );
                self::assertStringContainsString('<table>', $html);
                self::assertStringContainsString('<pre', $html);
            }

            if ($name === 'admin') {
                self::assertStringContainsString(
                    "První řádek bloku textu.<br>\nDruhý řádek",
                    $html,
                    'Admin must render the text block.',
                );
                self::assertStringNotContainsString('/--text', $html);
            }
        }
    }
}
