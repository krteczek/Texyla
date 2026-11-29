<?php

declare(strict_types=1);

namespace Texyla\Http;

if (!defined('TEXYLA_ENTRY')) {
    http_response_code(403);
    exit;
}

final class PhpInputStream implements RequestBodyReader
{
    public function read(): string
    {
        $input = file_get_contents('php://input');

        if ($input === false) {
            return '';
        }

        return $input;
    }
}