<?php

declare(strict_types=1);

namespace Texyla\Tests\Http;

use Texyla\Http\RequestContext;

final class FixedRequestContext implements RequestContext
{
    public function __construct(
        private readonly string $method = 'POST',
        private readonly string $contentType = 'application/json; charset=utf-8',
    ) {
    }

    public function getMethod(): string
    {
        return $this->method;
    }

    public function getContentType(): string
    {
        return $this->contentType;
    }
}
