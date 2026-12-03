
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
        if (!defined('TEXYLA_MAX_REQUEST_SIZE')) {
            throw new \RuntimeException(
                'Missing TEXYLA_MAX_REQUEST_SIZE configuration.'
            );
        }

        $maxBytes = TEXYLA_MAX_REQUEST_SIZE;

        if (
            !is_int($maxBytes)
            || $maxBytes < 1
            || $maxBytes >= PHP_INT_MAX
        ) {
            throw new \RuntimeException(
                'Invalid TEXYLA_MAX_REQUEST_SIZE configuration.'
            );
        }

        $stream = fopen('php://input', 'rb');

        if ($stream === false) {
            throw new \RuntimeException(
                'Unable to open PHP input stream.'
            );
        }

        try {
            $input = stream_get_contents($stream, $maxBytes + 1);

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
