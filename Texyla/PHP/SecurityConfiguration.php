<?php

declare(strict_types=1);

namespace Texyla;

if (!defined('TEXYLA_ENTRY')) {
    http_response_code(403);
    exit;
}

final class SecurityConfiguration
{
    private function __construct(
        private readonly int $maxRequestSize,
        private readonly int $maxInputLength,
        private readonly bool $logErrors,
    ) {
    }

    public static function fromConstants(): self
    {
        $constants = get_defined_constants(true);
        $userConstants = $constants['user'] ?? [];

        if (!array_key_exists('TEXYLA_MAX_REQUEST_SIZE', $userConstants)) {
            throw new \RuntimeException(
                'Missing TEXYLA_MAX_REQUEST_SIZE configuration.'
            );
        }

        $maxRequestSize = $userConstants['TEXYLA_MAX_REQUEST_SIZE'];

        if (
            !is_int($maxRequestSize)
            || $maxRequestSize < 1
            || $maxRequestSize >= PHP_INT_MAX
        ) {
            throw new \RuntimeException(
                'Invalid TEXYLA_MAX_REQUEST_SIZE configuration.'
            );
        }

        if (!array_key_exists('TEXYLA_MAX_INPUT_LENGTH', $userConstants)) {
            throw new \RuntimeException(
                'Missing TEXYLA_MAX_INPUT_LENGTH configuration.'
            );
        }

        $maxInputLength = $userConstants['TEXYLA_MAX_INPUT_LENGTH'];

        if (
            !is_int($maxInputLength)
            || $maxInputLength < 1
        ) {
            throw new \RuntimeException(
                'Invalid TEXYLA_MAX_INPUT_LENGTH configuration.'
            );
        }

        if (!array_key_exists('TEXYLA_LOG_ERRORS', $userConstants)) {
            throw new \RuntimeException(
                'Missing TEXYLA_LOG_ERRORS configuration.'
            );
        }

        $logErrors = $userConstants['TEXYLA_LOG_ERRORS'];

        if (!is_bool($logErrors)) {
            throw new \RuntimeException(
                'Invalid TEXYLA_LOG_ERRORS configuration.'
            );
        }

        return new self(
            $maxRequestSize,
            $maxInputLength,
            $logErrors,
        );
    }

    public function getMaxRequestSize(): int
    {
        return $this->maxRequestSize;
    }

    public function getMaxInputLength(): int
    {
        return $this->maxInputLength;
    }

    public function shouldLogErrors(): bool
    {
        return $this->logErrors;
    }
}
