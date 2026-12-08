<?php

declare(strict_types=1);

namespace Texyla\Http;

if (!defined('TEXYLA_ENTRY')) {
    http_response_code(403);
    exit;
}

interface RequestBodyReader
{
    public function read(int $maxBytes): string;
}