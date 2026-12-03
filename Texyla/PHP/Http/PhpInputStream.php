<?php

declare(strict_types=1);

namespace Texyla\Http;

use Texyla\SecurityConfiguration;

if (!defined('TEXYLA_ENTRY')) {
    http_response_code(403);
    exit;
}

final class PhpInputStream implements RequestBodyReader
{
    public function read(): string
    {
        $securityConfig = SecurityConfiguration::fromConstants();
        $maxBytes = $securityConfig->getMaxRequestSize();

        $stream = fopen('php://input', 'rb');

        if ($stream === false) {
            throw new \RuntimeException(
                'Unable to open PHP input stream.'
            );
        }

        try {
            $input = stream_get_contents(
                $stream,
                $maxBytes + 1,
            );

            if ($input === false) {
                throw new \RuntimeException(
                    'Unable to read PHP input stream.'
                );
            }

            return $input;
        } finally {
            fclose($stream);
        }
    }
}
