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
}
