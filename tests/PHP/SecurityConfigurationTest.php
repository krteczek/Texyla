<?php

declare(strict_types=1);

namespace Texyla\Tests;

use PHPUnit\Framework\TestCase;
use Texyla\SecurityConfiguration;

final class SecurityConfigurationTest extends TestCase
{
    public function testFromConstantsReadsDefinedConstants(): void
    {
        $config = SecurityConfiguration::fromConstants();

        self::assertSame(TEXYLA_MAX_REQUEST_SIZE, $config->getMaxRequestSize());
        self::assertSame(TEXYLA_MAX_INPUT_LENGTH, $config->getMaxInputLength());
        self::assertSame(TEXYLA_LOG_ERRORS, $config->shouldLogErrors());
    }
}
