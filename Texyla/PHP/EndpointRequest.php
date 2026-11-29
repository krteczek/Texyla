<?php

declare(strict_types=1);

namespace Texyla;

if (!defined('TEXYLA_ENTRY')) {
    http_response_code(403);
    exit;
}

final class EndpointRequest
{
    /**
     * @param array<string, mixed> $texyConfig
     */
    public function __construct(
        public readonly string $text,
        public readonly array $texyConfig,
    ) {
    }
}