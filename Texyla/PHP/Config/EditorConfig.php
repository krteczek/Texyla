<?php

declare(strict_types=1);

namespace Texyla\Config;

/**
 * UI konfigurace editoru. Předává se do JS v data-texyla-config.
 */
final class EditorConfig
{
    /**
     * @param list<string> $buttons
     */
    public function __construct(
        public readonly array $buttons = [],
        public readonly string $theme = 'default',
    ) {
    }

    /**
     * @return array{buttons: list<string>, theme: string}
     */
    public function toArray(): array
    {
        return [
            'buttons' => $this->buttons,
            'theme' => $this->theme,
        ];
    }
}