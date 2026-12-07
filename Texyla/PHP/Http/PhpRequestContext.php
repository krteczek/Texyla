<?php

declare(strict_types=1);

namespace Texyla\Http;

if (!defined('TEXYLA_ENTRY')) {
    http_response_code(403);
    exit;
}

final class PhpRequestContext implements RequestContext
{
    public function getMethod(): string
    {
        $method = $_SERVER['REQUEST_METHOD'] ?? '';
        return is_string($method) ? $method : '';
    }

    public function getContentType(): string
    {
        $contentType = $_SERVER['CONTENT_TYPE'] ?? '';
        return is_string($contentType) ? $contentType : '';
    }
}