<?php

declare(strict_types=1);

namespace Texyla\Tests\Http;

use Texyla\Http\RequestBodyReader;

final class StringRequestBodyReader implements RequestBodyReader
{
    public function __construct(private readonly string $body)
    {
    }

    public function read(int $maxBytes): string
    {
        return substr($this->body, 0, $maxBytes + 1);
    }
}
