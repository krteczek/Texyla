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

        self::assertSame(['phrase/strong', 'phrase/em'], $config['allowedSyntax']);
        self::assertSame([], $config['warnings']);
    }

    public function testExtractFiltersCustomSyntaxToWarnings(): void
    {
        $texy = new Texy();
        $texy->allowedSyntax = [];
        $texy->allowedSyntax['blog/mention'] = true; // uživatelská syntaxe
        $texy->allowedSyntax['phrase/strong'] = true;

        $config = Config::extract($texy);

        self::assertSame(['phrase/strong'], $config['allowedSyntax']);
        self::assertCount(1, $config['warnings']);
        self::assertSame('unknown-syntax', $config['warnings'][0]['code']);
        self::assertSame('blog/mention', $config['warnings'][0]['syntax']);
        self::assertStringContainsString('Z důvodu bezpečnosti', $config['warnings'][0]['message']);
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
        Config::apply($texy, [
            'allowedSyntax' => ['phrase/strong', 'phrase/em'],
        ]);

        self::assertTrue($texy->allowedSyntax['phrase/strong']);
        self::assertTrue($texy->allowedSyntax['phrase/em']);
        self::assertFalse($texy->allowedSyntax['phrase/code']);
    }

    public function testApplyEmptyListDisablesAll(): void
    {
        $texy = new Texy();
        Config::apply($texy, ['allowedSyntax' => []]);

        self::assertFalse($texy->allowedSyntax['phrase/strong']);
        self::assertFalse($texy->allowedSyntax['phrase/em']);
    }

    public function testApplyUnknownSyntaxThrows(): void
    {
        $texy = new Texy();
        $this->expectException(\InvalidArgumentException::class);
        $this->expectExceptionMessage('unknown syntax');

        Config::apply($texy, [
            'allowedSyntax' => ['phrase/neexistuje'],
        ]);
    }

    public function testApplyCustomSyntaxThrows(): void
    {
        $texy = new Texy();
        $this->expectException(\InvalidArgumentException::class);
        $this->expectExceptionMessage('unknown syntax');

        Config::apply($texy, [
            'allowedSyntax' => ['blog/mention'], // není v JSONu → chyba
        ]);
    }

    public function testApplyNonStringThrows(): void
    {
        $texy = new Texy();
        $this->expectException(\InvalidArgumentException::class);

        Config::apply($texy, ['allowedSyntax' => [42]]);
    }

    public function testApplyAssociativeArrayThrows(): void
    {
        $texy = new Texy();
        $this->expectException(\InvalidArgumentException::class);

        Config::apply($texy, [
            'allowedSyntax' => ['phrase/strong' => true],
        ]);
    }
}