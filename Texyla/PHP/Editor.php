<?php

declare(strict_types=1);

namespace Texyla;

use Texyla\Config\EditorConfig;
use Texyla\Config\TexyConfig;

/**
 * Připravuje HTML atributy a JSON konfiguraci pro textarea.
 */
final class Editor
{
    private const CONFIG_VERSION = 1;

    /**
     * Vrátí mapu HTML atribut → hodnota, s hodnotami escapovanými pro HTML atributový kontext.
     *
     * @return array<string, string>
     */
    public function getAttributes(
        EditorConfig $editorConfig = new EditorConfig(),
        TexyConfig $texyConfig = new TexyConfig(),
    ): array {
        return [
            'data-texyla' => '1',
            'data-texyla-config' => htmlspecialchars(
                $this->buildConfigJson($editorConfig, $texyConfig),
                ENT_QUOTES | ENT_HTML5,
                'UTF-8',
            ),
        ];
    }

    /**
     * Vrátí surový JSON (bez escapování).
     */
    public function getConfigJson(
        EditorConfig $editorConfig = new EditorConfig(),
        TexyConfig $texyConfig = new TexyConfig(),
    ): string {
        return $this->buildConfigJson($editorConfig, $texyConfig);
    }

    private function buildConfigJson(
        EditorConfig $editorConfig,
        TexyConfig $texyConfig,
    ): string {
        $data = [
            'version' => self::CONFIG_VERSION,
            'editor' => $editorConfig->toArray(),
            'texy' => $texyConfig->toArray(),
        ];

        return json_encode(
            $data,
            JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE,
        );
    }
}