<?php

declare(strict_types=1);

namespace Texyla;

use Texy\Texy;

if (!defined('TEXYLA_ENTRY')) {
    http_response_code(403);
    exit;
}


/**
 * Připravuje HTML atributy pro textarea.
 */
final class Editor
{
    /**
     * Vrátí mapu HTML atribut → hodnota.
     *
     * Všechny hodnoty jsou escapované pro HTML atributový kontext.
     *
     * @return array<string, string>
     */
    public function getAttributes(
        Texy $texy,
        string $endpoint,
        string $theme = 'default',
        string $assetsBaseUrl = 'texyla',
    ): array {
        $config = Config::extract($texy);

        return [
            'data-texyla' => '1',
            'data-texyla-config' => $this->escapeAttribute(Config::toJson($config)),
            'data-endpoint' => $this->escapeAttribute($endpoint),
            'data-theme' => $this->escapeAttribute($theme),
            'data-assets-base' => $this->escapeAttribute($assetsBaseUrl),
        ];
    }

    private function escapeAttribute(string $value): string
    {
        return htmlspecialchars($value, ENT_QUOTES | ENT_HTML5, 'UTF-8');
    }
}