<?php

declare(strict_types=1);

namespace Texyla;

/**
 * Připravuje HTML atributy a JSON konfiguraci pro textarea.
 */
final class Editor
{
    /**
     * Vrátí mapu HTML atribut → hodnota, s hodnotami escapovanými pro HTML atributový kontext.
     *
     * @param array<string, mixed> $editorConfig
     * @param array<string, mixed> $texyConfig
     * @return array<string, string>
     */
    public function getAttributes(
        array $editorConfig = [],
        array $texyConfig = [],
    ): array {
        throw new \LogicException('Not implemented yet.');
    }

    /**
     * Vrátí surový JSON (bez escapování).
     *
     * @param array<string, mixed> $editorConfig
     * @param array<string, mixed> $texyConfig
     */
    public function getConfigJson(
        array $editorConfig = [],
        array $texyConfig = [],
    ): string {
        throw new \LogicException('Not implemented yet.');
    }
}