<?php

declare(strict_types=1);

namespace Texyla\Config;

/**
 * UI konfigurace editoru. Předává se do JS v data-texyla-config.
 */
final class EditorConfig
{
    /**
     * @param list<string> $buttons  Volitelné – toolbar se primárně řídí allowedSyntax.
     */
    public function __construct(
        public readonly array $buttons = [],
        public readonly string $theme = 'default',
        public readonly string $endpointUrl = '/texyla/preview',
        public readonly string $assetsBaseUrl = '/texyla',
        public readonly bool $debug = false,
    ) {
    }

    /**
     * @return array{
     *     buttons: list<string>,
     *     theme: string,
     *     endpointUrl: string,
     *     assetsBaseUrl: string,
     *     debug: bool,
     * }
     */
    public function toArray(): array
    {
        return [
            'buttons' => $this->buttons,
            'theme' => $this->theme,
            'endpointUrl' => $this->endpointUrl,
            'assetsBaseUrl' => $this->assetsBaseUrl,
            'debug' => $this->debug,
        ];
    }
}