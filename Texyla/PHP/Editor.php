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
        ?string $assetsVersion = null,
        ?string $language = null,
        bool $languageSwitch = false,
    ): array {
        $config = Config::extract($texy);

        $attributes = [
            'data-texyla' => '1',
            'data-texyla-config' => $this->escapeAttribute(Config::toJson($config)),
            'data-endpoint' => $this->escapeAttribute($endpoint),
            'data-theme' => $this->escapeAttribute($theme),
            'data-assets-base' => $this->escapeAttribute($assetsBaseUrl),
        ];

        // Verze assetů brání prohlížeči použít zastaralé téma z cache.
        if ($assetsVersion !== null && $assetsVersion !== '') {
            $attributes['data-assets-version'] = $this->escapeAttribute($assetsVersion);
        }

        // Jazyk rozhraní editoru. Nesouvisí s typografickým Texy `locale`.
        // Bez atributu použije JS výchozí jazyk knihovny.
        if ($language !== null && trim($language) !== '') {
            $attributes['data-lang'] = $this->escapeAttribute($this->normalizeLanguage($language));
        }

        if ($languageSwitch) {
            $attributes['data-lang-switch'] = '1';
        }

        return $attributes;
    }

    private function normalizeLanguage(string $language): string
    {
        $normalized = strtolower(trim($language));

        if (preg_match('/^[a-z]{2,3}$/', $normalized) !== 1) {
            throw new \InvalidArgumentException(
                'Language must be a 2–3 letter code, for example "cs" or "en".',
            );
        }

        return $normalized;
    }

    private function escapeAttribute(string $value): string
    {
        return htmlspecialchars($value, ENT_QUOTES | ENT_HTML5, 'UTF-8');
    }
}