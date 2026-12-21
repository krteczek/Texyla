<?php

declare(strict_types=1);

namespace Texyla;

use Texy\Texy;

/**
 * Extrakce serializovatelné konfigurace z Texy instance (pro atributy textarey).

 * Nepřenáší se `htmlOutput.imageBasePath` (cesta na serverovém disku),
 * `config.emoticons` (mapa žije v serverovém souboru
 * texyla-emoticons.json, viz Config::loadEmoticons()), closure
 * (`config.linkResolver` a spol., renderery) ani vlastní syntaxe.
 *
 * Interní třída. Veřejné rozhraní je fasáda {@see Config}.
 *
 * @internal
 */
final class ConfigExtractor
{
    /**
     * Extrahuje serializovatelnou konfiguraci z Texy instance.
     *
     * @return array{
     *     allowedSyntax: list<string>,
     *     warnings: list<array{code: string, message: string, syntax: string}>,
     *     config: array<string, mixed>,
     *     htmlPolicy: array<string, mixed>,
     *     urlPolicy: array{linkPattern: ?string, imagePattern: ?string},
     *     htmlOutput: array<string, mixed>,
     * }
     */
    public static function extract(Texy $texy): array
    {
        $warnings = [];

        return [
            'allowedSyntax' => self::extractAllowedSyntax(
                $texy->allowedSyntax,
                $warnings,
            ),
            'warnings' => $warnings,
            'config' => [
                'typography' => $texy->config->typography,
                'locale' => $texy->config->locale,
                'locales' => self::ensureObject($texy->config->locales),
                'hyphenation' => $texy->config->hyphenation,
                'hyphenationWordLimit' => $texy->config->hyphenationWordLimit,
                'headingTop' => $texy->config->headingTop,
                'headingIds' => $texy->config->headingIds,
                'headingIdPrefix' => $texy->config->headingIdPrefix,
                'headingBalancing' => strtolower($texy->config->headingBalancing->name),
                'headingMoreMeansHigher' => $texy->config->headingMoreMeansHigher,
                'mergeLines' => $texy->config->mergeLines,
            ],
            'htmlPolicy' => [
                'allowedTags' => self::ensureObject(
                    self::normalizeAllowedTags($texy->htmlPolicy->allowedTags),
                ),
                'allowedClasses' => self::normalizeBooleanOrList(
                    $texy->htmlPolicy->allowedClasses,
                ),
                'allowedStyles' => self::normalizeBooleanOrList(
                    $texy->htmlPolicy->allowedStyles,
                ),
            ],
            'urlPolicy' => [
                'linkPattern' => $texy->urlPolicy->linkPattern,
                'imagePattern' => $texy->urlPolicy->imagePattern,
            ],
            'htmlOutput' => [
                'indent' => $texy->htmlOutput->indent,
                'preserveSpaces' => $texy->htmlOutput->preserveSpaces,
                'baseIndent' => $texy->htmlOutput->baseIndent,
                'lineWrap' => $texy->htmlOutput->lineWrap,
                'textAlignClasses' => self::ensureObject($texy->htmlOutput->textAlignClasses),
                'verticalAlignClasses' => self::ensureObject($texy->htmlOutput->verticalAlignClasses),
                'floatClasses' => self::ensureObject($texy->htmlOutput->floatClasses),
                'obfuscateEmail' => $texy->htmlOutput->obfuscateEmail,
                'imageParagraphTag' => $texy->htmlOutput->imageParagraphTag,
                'shortenUrls' => $texy->htmlOutput->shortenUrls,
                'emoticonClass' => $texy->htmlOutput->emoticonClass,
                'figureTag' => $texy->htmlOutput->figureTag,
                'figureClass' => $texy->htmlOutput->figureClass,
                'horizontalRuleClasses' => self::ensureObject($texy->htmlOutput->horizontalRuleClasses),
                'passHtmlComments' => $texy->htmlOutput->passHtmlComments,
                'imageBaseUrl' => $texy->htmlOutput->imageBaseUrl,
                'linkNoFollow' => $texy->htmlOutput->linkNoFollow,
                'linkBaseUrl' => $texy->htmlOutput->linkBaseUrl,
                'phraseTags' => self::ensureObject($texy->htmlOutput->phraseTags),
            ],
        ];
    }

    private static function ensureObject(mixed $value): mixed
    {
        if (is_array($value) && $value === []) {
            return new \stdClass();
        }

        return $value;
    }

    /**
     * Převede `htmlPolicy.allowedTags` z nativního tvaru Texy na tvar
     * přenosového kontraktu (mapa značka => bool|string|seznam atributů),
     * aby extract() nikdy nevyrobil konfiguraci, kterou vlastní validace
     * (JS i apply()) odmítá.
     *
     * Nativní tvary Texy 4 (`HtmlPolicy::getAllowedAttrs()`):
     *  - `true` = libovolné značky, `false` = žádné,
     *  - seznamový prvek `'strong'` = značka bez atributů,
     *  - `'strong' => true` = značka s libovolnými atributy,
     *  - `'strong' => ['class']` = jen vyjmenované atributy,
     *  - cokoli jiného (`false`, řetězec) = značka bez atributů,
     *  - klíč `'*'` značky nepovoluje; jeho atributy platí navíc na
     *    každém prvku (i generovaném Texy, pro modifikátory).
     *
     * Kontrakt `'*'` ani seznamový tvar nezná, takže se `'*'` rozpustí
     * do jednotlivých značek: `'*' => true` udělá z každé značky `true`,
     * seznam se přimíchá do atributů každé značky. Věrné to není jen
     * pro modifikátory na prvcích, které v mapě nejsou (generovaný
     * prvek mimo mapu o globální atributy přijde) – opačná volba,
     * doplnit do mapy všechny známé prvky, by povolila raw HTML
     * značky, které hostitel nepovolil.
     *
     * Duplicitní názvy v jiném zápisu se slévají podle pravidla Texy:
     * klíč zapsaný přesně malými písmeny má přednost, jinak vyhrává
     * první výskyt. Neplatné názvy značek a neřetězcové atributy se
     * zahodí (Texy je nikdy nepoužije, kontrakt je odmítá).
     *
     * @param bool|array<array-key, mixed> $allowedTags
     *
     * @return bool|array<string, bool|string|list<string>>
     */
    public static function normalizeAllowedTags(bool|array $allowedTags): bool|array
    {
        if (is_bool($allowedTags)) {
            return $allowedTags;
        }

        // Název malými písmeny => [zápis klíče, hodnota, přesný klíč?]
        $entries = [];

        foreach ($allowedTags as $key => $value) {
            if (is_int($key)) {
                if (!is_string($value)) {
                    continue;
                }

                $name = $value;
                $entryValue = [];
                $exact = false;
            } else {
                $name = $key;
                $entryValue = $value;
                $exact = $key === strtolower($key);
            }

            $lowercase = strtolower($name);

            if (!isset($entries[$lowercase]) || ($exact && !$entries[$lowercase][2])) {
                $entries[$lowercase] = [$name, $entryValue, $exact];
            }
        }

        $global = $entries['*'][1] ?? null;
        unset($entries['*']);

        $globalAttributes = is_array($global)
            ? self::stringList($global)
            : [];

        $result = [];

        foreach ($entries as [$name, $value]) {
            if (preg_match(TexyConfigRules::TAG_NAME_PATTERN, $name) !== 1) {
                continue;
            }

            $result[$name] = self::normalizeTagAttributes(
                $value,
                $global,
                $globalAttributes,
            );
        }

        return $result;
    }

    /**
     * Atributy jedné značky po rozpuštění globálního `'*'`.
     *
     * @param list<string> $globalAttributes
     *
     * @return bool|string|list<string>
     */
    private static function normalizeTagAttributes(
        mixed $value,
        mixed $global,
        array $globalAttributes,
    ): bool|string|array {
        if ($global === true || $value === true) {
            return true;
        }

        if (is_array($value)) {
            $attributes = self::stringList($value);

            foreach ($globalAttributes as $attribute) {
                if (!self::containsAttribute($attributes, $attribute)) {
                    $attributes[] = $attribute;
                }
            }

            return $attributes;
        }

        if ($globalAttributes !== []) {
            // Značka sama atributy nemá (false/řetězec), platí jen globální.
            return $globalAttributes;
        }

        // Bez globálních atributů se hodnota přenáší beze změny,
        // neplatný typ Texy čte jako značku bez atributů.
        return is_bool($value) || is_string($value) ? $value : [];
    }

    /**
     * @param list<string> $attributes
     */
    private static function containsAttribute(
        array $attributes,
        string $attribute,
    ): bool {
        foreach ($attributes as $existing) {
            if (strtolower($existing) === strtolower($attribute)) {
                return true;
            }
        }

        return false;
    }

    /**
     * `allowedClasses`/`allowedStyles`: kontrakt čeká boolean nebo
     * seznam řetězců; asociativní pole hostitele by se serializovalo
     * jako JSON objekt a JS validace by ho odmítla.
     *
     * @param bool|array<array-key, mixed> $value
     *
     * @return bool|list<string>
     */
    private static function normalizeBooleanOrList(bool|array $value): bool|array
    {
        return is_bool($value) ? $value : self::stringList($value);
    }

    /**
     * @param array<array-key, mixed> $value
     *
     * @return list<string>
     */
    private static function stringList(array $value): array
    {
        $result = [];

        foreach ($value as $item) {
            if (is_string($item)) {
                $result[] = $item;
            }
        }

        return $result;
    }

    /**
     * Převede asociativní pole syntaxí na seznam pouze povolených (true).
     * Uživatelské syntaxe (mimo valid-syntax-keys.json) vyfiltruje
     * a zaznamená do warnings.
     *
     * @param array<string, bool> $allowedSyntax
     * @param list<array{code: string, message: string, syntax: string}> $warnings
     * @return list<string>
     */
    private static function extractAllowedSyntax(
        array $allowedSyntax,
        array &$warnings,
    ): array {
        $validKeys = ConfigLoader::loadValidSyntaxKeys();
        $result = [];

        foreach ($allowedSyntax as $name => $enabled) {
            if ($enabled !== true) {
                continue;
            }

            if (in_array($name, $validKeys, true)) {
                $result[] = $name;
            } else {
                $warnings[] = [
                    'code' => 'unknown-syntax',
                    'message' => sprintf(
                        'Syntax "%s" is enabled in your Texy configuration, but Texyla does not know it. It was ignored for security reasons.',
                        $name,
                    ),
                    'syntax' => $name,
                ];
            }
        }

        return $result;
    }

    /**
     * @param array<string, mixed> $config
     */
    public static function toJson(array $config): string
    {
        return json_encode(
            $config,
            JSON_THROW_ON_ERROR
                | JSON_UNESCAPED_SLASHES
                | JSON_UNESCAPED_UNICODE
                | JSON_HEX_TAG
                | JSON_HEX_AMP
                | JSON_HEX_APOS
                | JSON_HEX_QUOT,
        );
    }
}
