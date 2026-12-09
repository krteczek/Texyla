<?php

declare(strict_types=1);

namespace Texyla\Tests\Http;

use Texyla\Http\ResponseEmitter;

final class CapturingResponseEmitter implements ResponseEmitter
{
    public ?int $statusCode = null;

    /** @var array<string, string> */
    public array $headers = [];

    public ?string $body = null;

    /**
     * @param array<string, string> $headers
     */
    public function emit(int $statusCode, array $headers, string $body): void
    {
        $this->statusCode = $statusCode;
        $this->headers = $headers;
        $this->body = $body;
    }
}
