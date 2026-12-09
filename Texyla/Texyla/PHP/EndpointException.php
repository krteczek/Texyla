<?php

declare(strict_types=1);

namespace Texyla;

final class EndpointException extends \RuntimeException
{
    public function __construct(
        public readonly string $errorCode,
        string $message,
        private readonly ?string $internalMessage = null,
    ) {
        parent::__construct($message);
    }

    public function hasInternalMessage(): bool
    {
        return $this->internalMessage !== null;
    }

    public function getInternalMessage(): ?string
    {
        return $this->internalMessage;
    }
}
