<?php

declare(strict_types=1);

namespace Texyla;

if (!defined('TEXYLA_ENTRY')) {
    http_response_code(403);
    exit;
}

final class EndpointException extends \RuntimeException
{
    public function __construct(
        public readonly string $errorCode,
        string $message,
    ) {
        parent::__construct($message);
    }
}