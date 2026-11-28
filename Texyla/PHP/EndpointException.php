<?php

declare(strict_types=1);

namespace Texyla;

final class EndpointException extends \RuntimeException
{
    public function __construct(
        public readonly string $errorCode,
        string $message,
    ) {
        parent::__construct($message);
    }
}