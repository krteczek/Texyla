<?php

declare(strict_types=1);

namespace Texyla\Tests;

use PHPUnit\Framework\TestCase;
use Texy\Texy;
use Texyla\Config;

final class ConfigTest extends TestCase
{
    public function testExtractReturnsListOfStrings(): void
    {
        $texy = new Texy();
        $texy->allowedSyntax = [];
        $texy->allowedSyntax['phrase/strong'] = true;
        $texy->allowedSyntax['phrase/em'] = true;
        $texy->allowedSyntax['phrase/code'] = false;

        $config = Config::extract($texy);

        self::assertIsArray($config['allowedSyntax']);
        self::assertSame(['phrase/strong', 'phrase/em'], $config['allowedSyntax']);
    }

    public function testExtractFiltersUnknownSyntaxToWarnings(): void
    {
        $texy = new Texy();
        $texy->allowedSyntax = [];
        $texy->allowedSyntax['heading/underlined'] = true; // známá v Texy, ne v Texyle
        $texy->allowedSyntax['phrase/strong'] = true;

        $config = Config::extract($texy);

        self::assertSame(['phrase/strong'], $config['allowedSyntax']);
        self::assertCount(1, $config['warnings']);
        self::assertSame('unknown-syntax', $config['warnings'][0]['code']);
        self::assertSame('heading/underlined', $config['warnings'][0]['syntax']);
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

    public function testApplyUnknownTexySyntaxThrows(): void
    {
        $texy = new Texy();
        $this->expectException(\InvalidArgumentException::class);
        $this->expectExceptionMessage('unknown syntax');

        Config::apply($texy, [
            'allowedSyntax' => ['phrase/neexistuje'],
        ]);
    }

    public function testApplyNonStringThrows(): void
    {
        $texy = new Texy();
        $this->expectException(\InvalidArgumentException::class);

        Config::apply($texy, [
            'allowedSyntax' => [42],
        ]);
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