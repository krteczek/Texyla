<?php

declare(strict_types=1);

namespace Texyla\Http;

if (!defined('TEXYLA_ENTRY')) {
    http_response_code(403);
    exit;
}

interface RequestContext
{
    public function getMethod(): string;
    public function getContentType(): string;
}