<?php

declare(strict_types=1);

namespace Texyla\Tests;

use PHPUnit\Framework\TestCase;
use Texyla\Endpoint;

/**
 * The demo profiles promise only what the preview can deliver:
 * no styled text anywhere (the shipped ceiling forbids inline
 * styles, so the button would be dead), emoticons everywhere,
 * and a comment-style lite profile without code, headings or a
 * link button.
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

    public function testNoProfileEnablesStyledText(): void
    {
        foreach ($this->profiles() as $name => $profile) {
            self::assertNotContains(
                'phrase/span',
                $this->syntaxes($profile),
                "Profile {$name} must not enable phrase/span.",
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

    public function testEmoticonRendersThroughEndpointWithShippedCap(): void
    {
        $endpoint = new Endpoint();

        foreach ($this->profiles() as $name => $profile) {
            // null server cap = the shipped texyla-security.json,
            // null emoticons = the shipped texyla-emoticons.json.
            $html = $endpoint->render('Ahoj :-)', $profile);

            self::assertStringContainsString(
                '🙂',
                $html,
                "Profile {$name} must render the emoticon.",
            );
            self::assertStringNotContainsString(':-)', $html);
        }
    }

    public function testDemoTextFitsByteCounterLimit(): void
    {
        $text = file_get_contents(__DIR__ . '/../../demo/demo.txt');

        self::assertIsString($text);
        self::assertLessThan(1500, strlen($text));
        self::assertStringContainsString(':-)', $text);
    }
}
