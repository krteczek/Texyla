<?php

declare(strict_types=1);

namespace Texyla;

use Texy\Texy;

if (!defined('TEXYLA_ENTRY')) {
    http_response_code(403);
    exit;
}

final class Config
{
    /**
     * Cache pro loadValidSyntaxKeys().
     *
     * @var list<string>|null
     */
    private static ?array $validSyntaxKeysCache = null;

    /**
     * Cache načtených konfigurací zabezpečení podle cesty.
     *
     * @var array<string, array<string, mixed>>
     */
    private static array $serverConfigCache = [];

    /**
     * Název konfiguračního souboru, který se hledá v adresáři aplikace.
     */
    private const SECURITY_FILE = 'texyla-security.json';

    /** Nejdelší povolená předpona id nadpisů (ve znacích). */
    private const MAX_HEADING_ID_PREFIX_LENGTH = 64;

    /** Meze `hyphenationWordLimit` (Texy z něj skládá kvantifikátor regulárního výrazu). */
    private const MIN_HYPHENATION_WORD_LIMIT = 0;
    private const MAX_HYPHENATION_WORD_LIMIT = 1000;

    /**
     * Podporované položky bloku "config".
     *
     * @var list<string>
     */
    private const TEXY_CONFIG_KEYS = [
        'typography',
        'hyphenation',
        'headingIds',
        'mergeLines',
        'locale',
        'headingTop',
        'headingIdPrefix',
        'hyphenationWordLimit',
    ];

    /**
     * Načte registr platných syntaxí Texy 4.
     *
     * Zdroj: Texyla/config/valid-syntax-keys.json — jediný zdroj pravdy
     * pro PHP i JS/TS. Obsahuje všechny nativní syntaxe Texy 4.
     *
     * @return list<string>
     *
     * @throws \RuntimeException při chybě načtení nebo neplatné struktuře
     */
    public static function loadValidSyntaxKeys(): array
    {
        if (self::$validSyntaxKeysCache !== null) {
            return self::$validSyntaxKeysCache;
        }

        $path = __DIR__ . '/../config/valid-syntax-keys.json';
        $raw = @file_get_contents($path);

        if ($raw === false) {
            throw new \RuntimeException(
                sprintf('Nelze načíst registr syntaxí: %s', $path),
            );
        }

        try {
            $data = json_decode($raw, true, flags: JSON_THROW_ON_ERROR);
        } catch (\JsonException $e) {
            throw new \RuntimeException(
                sprintf('Neplatný JSON v registru syntaxí: %s', $e->getMessage()),
                0,
                $e,
            );
        }

        if (!is_array($data) || !array_is_list($data)) {
            throw new \RuntimeException('Registr syntaxí musí být pole.');
        }

        $result = [];

        foreach ($data as $i => $key) {
            if (!is_string($key)) {
                throw new \RuntimeException(
                    sprintf('Položka %d v registru syntaxí musí být řetězec.', $i),
                );
            }

            $result[] = $key;
        }

        self::$validSyntaxKeysCache = $result;

        return $result;
    }

    /**
     * Načte serverový strop.
     *
     * Pořadí hledání:
     *  1. `$configDir/texyla-security.json` (adresář mimo balíček),
     *  2. `TEXYLA_CONFIG_DIR/texyla-security.json`, je-li konstanta definovaná,
     *  3. `Texyla/config/texyla-security.json` (soubor dodávaný s knihovnou).
     *
     * Když soubor v adresáři aplikace neexistuje, použije se dodávaný.
     * Když existuje, ale je neplatný, vyhodí se výjimka: politika se
     * nikdy nesmí tiše změnit na jinou, než jakou aplikace napsala.
     *
     * @param string|null $configDir Adresář s konfigurací aplikace.
     *
     * @return array<string, mixed>
     *
     * @throws \RuntimeException při chybě načtení nebo neplatné struktuře
     */
    public static function loadServerConfig(?string $configDir = null): array
    {
        $external = self::resolveServerConfigPath($configDir);

        if ($external !== null) {
            return self::readServerConfig($external);
        }

        return self::readServerConfig(
            __DIR__ . '/../config/' . self::SECURITY_FILE,
        );
    }

    /**
     * Cache pro loadEndpointContentType().
     *
     * @var array{request: string, response: string}|null
     */
    private static ?array $endpointContentTypeCache = null;

    /**
     * Načte Content-Type hlavičky pro endpoint.
     *
     * @return array{request: string, response: string}
     *
     * @throws \RuntimeException při chybě načtení nebo neplatné struktuře
     */
    public static function loadEndpointContentType(): array
    {
        if (self::$endpointContentTypeCache !== null) {
            return self::$endpointContentTypeCache;
        }

        $path = __DIR__ . '/../config/endpoint-content-type.json';
        $raw = @file_get_contents($path);

        if ($raw === false) {
            throw new \RuntimeException(
                sprintf('Nelze načíst content-type: %s', $path),
            );
        }

        try {
            $data = json_decode($raw, true, flags: JSON_THROW_ON_ERROR);
        } catch (\JsonException $e) {
            throw new \RuntimeException(
                sprintf('Neplatný JSON v content-type: %s', $e->getMessage()),
                0,
                $e,
            );
        }

        if (!is_array($data)) {
            throw new \RuntimeException(
                'content-type.json musí být objekt.',
            );
        }

        if (!isset($data['request'], $data['response'])) {
            throw new \RuntimeException(
                'content-type.json musí obsahovat "request" a "response".',
            );
        }

        $request = $data['request'];
        $response = $data['response'];

        if (!is_string($request)) {
            throw new \RuntimeException(
                'content-type.json: "request" musí být řetězec.',
            );
        }

        if (!is_string($response)) {
            throw new \RuntimeException(
                'content-type.json: "response" musí být řetězec.',
            );
        }

        self::$endpointContentTypeCache = [
            'request' => $request,
            'response' => $response,
        ];
        return self::$endpointContentTypeCache;
    }        
    /**
     * Zjistí, zda existuje konfigurace v adresáři aplikace.
     *
     * @throws \RuntimeException při neplatné hodnotě TEXYLA_CONFIG_DIR
     */
    private static function resolveServerConfigPath(
        ?string $configDir,
    ): ?string {
        $directory = $configDir;

        if ($directory === null && defined('TEXYLA_CONFIG_DIR')) {
            $constant = constant('TEXYLA_CONFIG_DIR');

            if (!is_string($constant) || $constant === '') {
                throw new \RuntimeException(
                    'TEXYLA_CONFIG_DIR musí být neprázdný řetězec.',
                );
            }

            $directory = $constant;
        }

        if ($directory === null || $directory === '') {
            return null;
        }

        $path = rtrim($directory, '/\\')
            . DIRECTORY_SEPARATOR
            . self::SECURITY_FILE;

        return is_file($path) ? $path : null;
    }

    /**
     * Načte a zvaliduje jeden konfigurační soubor.
     *
     * @return array<string, mixed>
     *
     * @throws \RuntimeException při chybě načtení nebo neplatné struktuře
     */
    private static function readServerConfig(string $path): array
    {
        if (array_key_exists($path, self::$serverConfigCache)) {
            return self::$serverConfigCache[$path];
        }

        $raw = @file_get_contents($path);

        if ($raw === false) {
            throw new \RuntimeException(
                sprintf('Nelze načíst konfiguraci zabezpečení: %s', $path),
            );
        }

        try {
            $data = json_decode($raw, true, flags: JSON_THROW_ON_ERROR);
        } catch (\JsonException $e) {
            throw new \RuntimeException(
                sprintf(
                    'Neplatný JSON v konfiguraci zabezpečení (%s): %s',
                    $path,
                    $e->getMessage(),
                ),
                0,
                $e,
            );
        }

        if (!is_array($data)) {
            throw new \RuntimeException(
                sprintf('Konfigurace zabezpečení musí být objekt: %s', $path),
            );
        }

        // Prázdný objekt znamená "žádný strop".
        if ($data === []) {
            self::$serverConfigCache[$path] = [];

            return [];
        }

        if (array_is_list($data)) {
            throw new \RuntimeException(
                sprintf('Konfigurace zabezpečení musí být objekt: %s', $path),
            );
        }

        foreach ($data as $key => $_value) {
            if ($key !== 'serverConfig') {
                throw new \RuntimeException(
                    sprintf(
                        'Neznámý klíč v konfiguraci zabezpečení (%s): "%s".',
                        $path,
                        (string) $key,
                    ),
                );
            }
        }

        $serverConfig = $data['serverConfig'] ?? null;

        if ($serverConfig === null) {
            self::$serverConfigCache[$path] = [];

            return [];
        }

        if (!is_array($serverConfig)) {
            throw new \RuntimeException(
                sprintf(
                    '"serverConfig" v konfiguraci zabezpečení musí být objekt nebo null: %s',
                    $path,
                ),
            );
        }

        /** @var array<string, mixed> $serverConfig */
        self::$serverConfigCache[$path] = $serverConfig;

        return $serverConfig;
    }

    /**
     * Extrahuje serializovatelnou konfiguraci z Texy instance.
     *
     * @return array{
     *     allowedSyntax: list<string>,
     *     warnings: list<array{code: string, message: string, syntax: string}>,
     *     config: array<string, mixed>,
     *     htmlPolicy: array<string, mixed>,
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
                'locale' => $texy->config->locale,
                'typography' => $texy->config->typography,
                'hyphenation' => $texy->config->hyphenation,
                'hyphenationWordLimit' => $texy->config->hyphenationWordLimit,
                'headingTop' => $texy->config->headingTop,
                'headingIds' => $texy->config->headingIds,
                'headingIdPrefix' => $texy->config->headingIdPrefix,
                'mergeLines' => $texy->config->mergeLines,
            ],
            'htmlPolicy' => [
                'allowedTags' => self::ensureObject($texy->htmlPolicy->allowedTags),
                'allowedClasses' => $texy->htmlPolicy->allowedClasses,
                'allowedStyles' => $texy->htmlPolicy->allowedStyles,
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
        $validKeys = self::loadValidSyntaxKeys();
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
                        'Syntaxe "%s" je povolena ve vašem nastavení Texy, ale Texyla ji nezná. Z důvodu bezpečnosti byla ignorována.',
                        $name,
                    ),
                    'syntax' => $name,
                ];
            }
        }

        return $result;
    }

    /**
     * Aplikuje konfiguraci na Texy instanci.
     *
     * Neplatné položky se ignorují, ostatní platné položky se aplikují.
     *
     * @param array<string, mixed> $config
     *
     * @return array{
     *     error: list<array{code: string, message: string}>,
     *     warning: list<array{code: string, message: string}>
     * }
     */
    public static function apply(Texy $texy, array $config): array
    {
        $messages = [
            'error' => [],
            'warning' => [],
        ];

        // Bezpečné výchozí nastavení.
        $texy->allowedSyntax = self::createDefaultDisabledSyntaxes();
        $texy->htmlPolicy->allowedTags = false;
        $texy->htmlPolicy->allowedClasses = false;
        $texy->htmlPolicy->allowedStyles = false;

        $knownOptions = [
            'allowedSyntax',
            'config',
            'htmlPolicy',
        ];

        foreach ($config as $key => $_value) {
            if (!in_array($key, $knownOptions, true)) {
                self::addWarning(
                    $messages,
                    'UNKNOWN_CONFIG_OPTION',
                    sprintf('Unknown configuration option "%s" was ignored.', $key),
                );
            }
        }

        if (array_key_exists('allowedSyntax', $config)) {
            self::applyAllowedSyntax(
                $texy,
                $config['allowedSyntax'],
                $messages,
            );
        }

        if (array_key_exists('config', $config)) {
            self::applyTexyConfig(
                $texy,
                $config['config'],
                $messages,
            );
        }

        if (array_key_exists('htmlPolicy', $config)) {
            self::applyHtmlPolicy(
                $texy,
                $config['htmlPolicy'],
                $messages,
            );
        }

        return $messages;
    }

    /**
     * Protne klientskou konfiguraci se serverovým stropem.
     *
     * Serverový strop má stejný tvar jako konfigurace instance. Texyla ho
     * nikdy nepoužije k rozšíření toho, co poslal klient – jen k zúžení.
     * Co server nezmíní, zůstává na klientovi. Klíč, který klient vůbec
     * neposlal, se stropem nedoplňuje (platí bezpečný výchozí stav
     * z apply()).
     *
     * @param array<string, mixed> $requested
     * @param array<string, mixed> $server
     *
     * @return array{
     *     config: array<string, mixed>,
     *     messages: array{
     *         error: list<array{code: string, message: string}>,
     *         warning: list<array{code: string, message: string}>
     *     }
     * }
     *
     * @throws \InvalidArgumentException při neplatném serverovém stropu
     */
    public static function constrain(array $requested, array $server): array
    {
        $messages = [
            'error' => [],
            'warning' => [],
        ];

        $knownOptions = ['allowedSyntax', 'config', 'htmlPolicy'];

        foreach ($server as $key => $_value) {
            if (!in_array($key, $knownOptions, true)) {
                throw new \InvalidArgumentException(
                    sprintf('Unknown server config option "%s".', $key),
                );
            }
        }

        $result = $requested;

        if (array_key_exists('allowedSyntax', $server)) {
            $result = self::constrainAllowedSyntax(
                $result,
                $server['allowedSyntax'],
                $messages,
            );
        }

        if (array_key_exists('config', $server)) {
            $result = self::constrainTexyConfig(
                $result,
                $server['config'],
                $messages,
            );
        }

        if (array_key_exists('htmlPolicy', $server)) {
            $result = self::constrainHtmlPolicy(
                $result,
                $server['htmlPolicy'],
                $messages,
            );
        }

        return [
            'config' => $result,
            'messages' => $messages,
        ];
    }

    /**
     * @param array<string, mixed> $requested
     * @param array{
     *     error: list<array{code: string, message: string}>,
     *     warning: list<array{code: string, message: string}>
     * } $messages
     *
     * @return array<string, mixed>
     */
    private static function constrainAllowedSyntax(
        array $requested,
        mixed $server,
        array &$messages,
    ): array {
        if (!is_array($server) || !array_is_list($server)) {
            throw new \InvalidArgumentException(
                'Server config "allowedSyntax" must be a list of strings.',
            );
        }

        $validKeys = self::loadValidSyntaxKeys();
        $allowed = [];

        foreach ($server as $name) {
            if (!is_string($name) || !in_array($name, $validKeys, true)) {
                throw new \InvalidArgumentException(
                    'Server config "allowedSyntax" contains an unknown syntax.',
                );
            }

            $allowed[] = $name;
        }

        if (!array_key_exists('allowedSyntax', $requested)) {
            return $requested;
        }

        $client = $requested['allowedSyntax'];

        if (!is_array($client) || !array_is_list($client)) {
            // Neplatný tvar ohlásí až apply() – tady ho neměníme.
            return $requested;
        }

        $kept = [];
        $removed = [];

        foreach ($client as $name) {
            if (is_string($name) && !in_array($name, $allowed, true)) {
                $removed[] = $name;

                continue;
            }

            $kept[] = $name;
        }

        foreach ($removed as $name) {
            self::addWarning(
                $messages,
                'SERVER_RESTRICTED_SYNTAX',
                sprintf(
                    'Syntax "%s" is not allowed by the server configuration.',
                    $name,
                ),
            );
        }

        $requested['allowedSyntax'] = $kept;

        return $requested;
    }

    /**
     * @param array<string, mixed> $requested
     * @param array{
     *     error: list<array{code: string, message: string}>,
     *     warning: list<array{code: string, message: string}>
     * } $messages
     *
     * @return array<string, mixed>
     */
    private static function constrainTexyConfig(
        array $requested,
        mixed $server,
        array &$messages,
    ): array {
        if (!is_array($server) || (array_is_list($server) && $server !== [])) {
            throw new \InvalidArgumentException(
                'Server config "config" must be an object.',
            );
        }

        foreach ($server as $key => $value) {
            if (!in_array($key, self::TEXY_CONFIG_KEYS, true)) {
                throw new \InvalidArgumentException(
                    sprintf(
                        'Unknown server config option "config.%s".',
                        $key,
                    ),
                );
            }

            self::assertServerConfigValue($key, $value);
        }

        $current = $requested['config'] ?? null;

        if (!is_array($current) || (array_is_list($current) && $current !== [])) {
            return $requested;
        }

        foreach ($server as $key => $value) {
            $hadValue = array_key_exists($key, $current);
            $previous = $current[$key] ?? null;

            $current[$key] = $value;

            if ($hadValue && $previous !== $value) {
                self::addWarning(
                    $messages,
                    'SERVER_FORCED_CONFIG',
                    sprintf(
                        'config.%s was overridden by the server configuration.',
                        $key,
                    ),
                );
            }
        }

        $requested['config'] = $current;

        return $requested;
    }

    /**
     * @param array<string, mixed> $requested
     * @param array{
     *     error: list<array{code: string, message: string}>,
     *     warning: list<array{code: string, message: string}>
     * } $messages
     *
     * @return array<string, mixed>
     */
    private static function constrainHtmlPolicy(
        array $requested,
        mixed $server,
        array &$messages,
    ): array {
        if (!is_array($server) || (array_is_list($server) && $server !== [])) {
            throw new \InvalidArgumentException(
                'Server config "htmlPolicy" must be an object.',
            );
        }

        $knownOptions = ['allowedTags', 'allowedClasses', 'allowedStyles'];

        foreach ($server as $key => $_value) {
            if (!in_array($key, $knownOptions, true)) {
                throw new \InvalidArgumentException(
                    sprintf(
                        'Unknown server config option "htmlPolicy.%s".',
                        $key,
                    ),
                );
            }
        }

        $current = $requested['htmlPolicy'] ?? null;

        if (!is_array($current)) {
            return $requested;
        }

        foreach ($server as $key => $serverValue) {
            if (!array_key_exists($key, $current)) {
                continue;
            }

            $clientValue = $current[$key];

            if ($key === 'allowedTags') {
                if (!is_array($clientValue) && !is_bool($clientValue)) {
                    continue;
                }

                $effective = self::constrainTags(
                    $clientValue,
                    self::serverTags($serverValue),
                );
            } else {
                if (!is_array($clientValue) && !is_bool($clientValue)) {
                    continue;
                }

                $effective = self::constrainBooleanOrList(
                    $clientValue,
                    self::serverBooleanOrList($serverValue, $key),
                );
            }

            if ($effective !== $clientValue) {
                self::addWarning(
                    $messages,
                    'SERVER_RESTRICTED_HTML_POLICY',
                    sprintf(
                        'htmlPolicy.%s was restricted by the server configuration.',
                        $key,
                    ),
                );
            }

            $current[$key] = $effective;
        }

        $requested['htmlPolicy'] = $current;

        return $requested;
    }

    /** @return array<string, mixed>|bool */
    private static function serverTags(mixed $value): array|bool
    {
        if (is_bool($value)) {
            return $value;
        }

        if (!is_array($value)) {
            throw new \InvalidArgumentException(
                'Server config "htmlPolicy.allowedTags" must be a boolean or object.',
            );
        }

        foreach ($value as $tag => $attributes) {
            if (!is_string($tag)) {
                throw new \InvalidArgumentException(
                    'Server config "htmlPolicy.allowedTags" keys must be strings.',
                );
            }

            if (is_bool($attributes) || is_string($attributes)) {
                continue;
            }

            if (!is_array($attributes)) {
                throw new \InvalidArgumentException(
                    'Server config "htmlPolicy.allowedTags" values must be boolean, string, or array.',
                );
            }

            foreach ($attributes as $attribute) {
                if (!is_string($attribute)) {
                    throw new \InvalidArgumentException(
                        'Server config "htmlPolicy.allowedTags" attribute lists must contain strings only.',
                    );
                }
            }
        }

        /** @var array<string, mixed> $value */
        return $value;
    }

    /** @return array<int, string>|bool */
    private static function serverBooleanOrList(
        mixed $value,
        string $key,
    ): array|bool {
        if (is_bool($value)) {
            return $value;
        }

        if (!is_array($value) || !array_is_list($value)) {
            throw new \InvalidArgumentException(
                sprintf(
                    'Server config "htmlPolicy.%s" must be a boolean or list of strings.',
                    $key,
                ),
            );
        }

        $result = [];

        foreach ($value as $item) {
            if (!is_string($item)) {
                throw new \InvalidArgumentException(
                    sprintf(
                        'Server config "htmlPolicy.%s" must contain strings only.',
                        $key,
                    ),
                );
            }

            $result[] = $item;
        }

        return $result;
    }

    /**
     * @param array<mixed, mixed>|bool $requested
     * @param array<mixed, mixed>|bool $server
     *
     * @return array<mixed, mixed>|bool
     */
    private static function constrainTags(
        array|bool $requested,
        array|bool $server,
    ): array|bool {
        if ($server === false || $requested === false) {
            return false;
        }

        if ($server === true) {
            return $requested;
        }

        if ($requested === true) {
            return $server;
        }

        $result = [];

        foreach ($server as $tag => $serverAttributes) {
            if (!array_key_exists($tag, $requested)) {
                continue;
            }

            $result[$tag] = self::constrainAttributes(
                $requested[$tag],
                $serverAttributes,
            );
        }

        return $result;
    }

    /**
     * @param array<mixed, mixed>|bool $requested
     * @param array<mixed, mixed>|bool $server
     *
     * @return array<mixed, mixed>|bool
     */
    private static function constrainBooleanOrList(
        array|bool $requested,
        array|bool $server,
    ): array|bool {
        if ($server === false || $requested === false) {
            return false;
        }

        if ($server === true) {
            return $requested;
        }

        if ($requested === true) {
            return $server;
        }

        return array_values(
            array_intersect(
                self::stringItems($requested),
                self::stringItems($server),
            ),
        );
    }

    /**
     * Průnik atributů jednoho tagu (klient × server).
     *
     * Hodnotu u tagu čte Texy 4 takto (`HtmlPolicy::getAllowedAttrs()`):
     *  - `true` = libovolné atributy,
     *  - seznam = jen vyjmenované atributy,
     *  - cokoli jiného (`false`, `''`, jiný řetězec) = tag je povolený,
     *    ale bez atributů.
     *
     * Výsledek nikdy nepovolí víc, než chtěl klient, ani víc, než dovolí
     * server.
     *
     * @param mixed $requested
     * @param mixed $server
     *
     * @return array<int, string>|bool|string
     */
    private static function constrainAttributes(
        mixed $requested,
        mixed $server,
    ): array|bool|string {
        if ($server === true) {
            return self::attributeValue($requested);
        }

        if ($requested === true) {
            return self::attributeValue($server);
        }

        if (!is_array($requested)) {
            // Klient sám nechce žádné atributy; nic se nerozšiřuje.
            return self::attributeValue($requested);
        }

        if (!is_array($server)) {
            // Server atributy nedovoluje.
            return self::attributeValue($server);
        }

        return array_values(
            array_intersect(
                self::stringItems($requested),
                self::stringItems($server),
            ),
        );
    }

    /** @return array<int, string>|bool|string */
    private static function attributeValue(mixed $value): array|bool|string
    {
        if (is_bool($value) || is_string($value)) {
            return $value;
        }

        if (is_array($value)) {
            return self::stringItems($value);
        }

        throw new \InvalidArgumentException(
            'Server config "htmlPolicy.allowedTags" contains an invalid value.',
        );
    }

    /**
     * @param array<mixed, mixed> $values
     *
     * @return array<int, string>
     */
    private static function stringItems(array $values): array
    {
        $result = [];

        foreach ($values as $value) {
            if (is_string($value)) {
                $result[] = $value;
            }
        }

        return $result;
    }

    private static function assertServerConfigValue(
        string $key,
        mixed $value,
    ): void {
        if (in_array($key, ['locale', 'headingIdPrefix'], true)) {
            if (!is_string($value)) {
                throw new \InvalidArgumentException(
                    sprintf('Server config "config.%s" must be a string.', $key),
                );
            }

            if (
                $key === 'headingIdPrefix'
                && mb_strlen($value, 'UTF-8') > self::MAX_HEADING_ID_PREFIX_LENGTH
            ) {
                throw new \InvalidArgumentException(
                    sprintf(
                        'Server config "config.headingIdPrefix" must be at most %d characters.',
                        self::MAX_HEADING_ID_PREFIX_LENGTH,
                    ),
                );
            }

            return;
        }

        if ($key === 'hyphenationWordLimit') {
            if (
                !is_int($value)
                || $value < self::MIN_HYPHENATION_WORD_LIMIT
                || $value > self::MAX_HYPHENATION_WORD_LIMIT
            ) {
                throw new \InvalidArgumentException(
                    sprintf(
                        'Server config "config.hyphenationWordLimit" must be an integer between %d and %d.',
                        self::MIN_HYPHENATION_WORD_LIMIT,
                        self::MAX_HYPHENATION_WORD_LIMIT,
                    ),
                );
            }

            return;
        }

        if ($key === 'headingTop') {
            if (!is_int($value) || $value < 1 || $value > 6) {
                throw new \InvalidArgumentException(
                    'Server config "config.headingTop" must be an integer between 1 and 6.',
                );
            }

            return;
        }

        if (!is_int($value) && !is_bool($value)) {
            throw new \InvalidArgumentException(
                sprintf(
                    'Server config "config.%s" must be an integer or boolean.',
                    $key,
                ),
            );
        }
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

    /**
     * @return array<string, false>
     */
    private static function createDefaultDisabledSyntaxes(): array
    {
        $result = [];

        foreach (self::loadValidSyntaxKeys() as $name) {
            $result[$name] = false;
        }

        return $result;
    }

    /**
     * @param mixed $value
     * @param array{
     *     error: list<array{code: string, message: string}>,
     *     warning: list<array{code: string, message: string}>
     * } $messages
     */
    private static function applyAllowedSyntax(
        Texy $texy,
        mixed $value,
        array &$messages,
    ): void {
        if (!is_array($value) || !array_is_list($value)) {
            self::addError(
                $messages,
                'INVALID_ALLOWED_SYNTAX',
                'allowedSyntax must be a list of strings.',
            );

            return;
        }

        $validKeys = self::loadValidSyntaxKeys();

        foreach ($value as $name) {
            if (!is_string($name)) {
                self::addError(
                    $messages,
                    'INVALID_ALLOWED_SYNTAX_ITEM',
                    'allowedSyntax must contain only strings.',
                );

                continue;
            }

            if (!in_array($name, $validKeys, true)) {
                self::addWarning(
                    $messages,
                    'UNKNOWN_SYNTAX',
                    sprintf('Unknown syntax "%s" was ignored.', $name),
                );

                continue;
            }

            $texy->allowedSyntax[$name] = true;
        }
    }

    /**
     * @param mixed $value
     * @param array{
     *     error: list<array{code: string, message: string}>,
     *     warning: list<array{code: string, message: string}>
     * } $messages
     */
    private static function applyTexyConfig(
        Texy $texy,
        mixed $value,
        array &$messages,
    ): void {
        if (!is_array($value) || (array_is_list($value) && $value !== [])) {
            self::addError(
                $messages,
                'INVALID_TEXY_CONFIG',
                'config must be an object.',
            );

            return;
        }

        $knownOptions = self::TEXY_CONFIG_KEYS;

        foreach ($value as $key => $optionValue) {
            if (!is_string($key) || !in_array($key, $knownOptions, true)) {
                self::addWarning(
                    $messages,
                    'UNKNOWN_TEXY_CONFIG_OPTION',
                    sprintf('Unknown config option "%s" was ignored.', (string) $key),
                );

                continue;
            }

            if (in_array($key, [
                'typography',
                'hyphenation',
                'headingIds',
                'mergeLines',
            ], true)) {
                if (!is_bool($optionValue)) {
                    self::addError(
                        $messages,
                        'INVALID_TEXY_CONFIG_VALUE',
                        sprintf('config.%s must be a boolean.', $key),
                    );

                    continue;
                }

                $texy->config->$key = $optionValue;

                continue;
            }

            if (in_array($key, ['locale', 'headingIdPrefix'], true)) {
                if (!is_string($optionValue)) {
                    self::addError(
                        $messages,
                        'INVALID_TEXY_CONFIG_VALUE',
                        sprintf('config.%s must be a string.', $key),
                    );

                    continue;
                }

                if ($key === 'locale' && !array_key_exists($optionValue, $texy->config->locales)) {
                    self::addError(
                        $messages,
                        'INVALID_TEXY_CONFIG_VALUE',
                        sprintf(
                            'config.locale must be one of: %s.',
                            implode(', ', array_map('strval', array_keys($texy->config->locales))),
                        ),
                    );

                    continue;
                }

                if (
                    $key === 'headingIdPrefix'
                    && mb_strlen($optionValue, 'UTF-8') > self::MAX_HEADING_ID_PREFIX_LENGTH
                ) {
                    self::addError(
                        $messages,
                        'INVALID_TEXY_CONFIG_VALUE',
                        sprintf(
                            'config.headingIdPrefix must be at most %d characters.',
                            self::MAX_HEADING_ID_PREFIX_LENGTH,
                        ),
                    );

                    continue;
                }

                $texy->config->$key = $optionValue;

                continue;
            }

            if ($key === 'headingTop') {
                if (!is_int($optionValue) || $optionValue < 1 || $optionValue > 6) {
                    self::addError(
                        $messages,
                        'INVALID_TEXY_CONFIG_VALUE',
                        'config.headingTop must be an integer between 1 and 6.',
                    );
                    continue;
                }
                $texy->config->headingTop = $optionValue;
                continue;
            }

            if ($key === 'hyphenationWordLimit') {
                if (
                    !is_int($optionValue)
                    || $optionValue < self::MIN_HYPHENATION_WORD_LIMIT
                    || $optionValue > self::MAX_HYPHENATION_WORD_LIMIT
                ) {
                    self::addError(
                        $messages,
                        'INVALID_TEXY_CONFIG_VALUE',
                        sprintf(
                            'config.hyphenationWordLimit must be an integer between %d and %d.',
                            self::MIN_HYPHENATION_WORD_LIMIT,
                            self::MAX_HYPHENATION_WORD_LIMIT,
                        ),
                    );

                    continue;
                }

                $texy->config->hyphenationWordLimit = $optionValue;

                continue;
            }

            if (!is_int($optionValue)) {
                self::addError(
                    $messages,
                    'INVALID_TEXY_CONFIG_VALUE',
                    sprintf('config.%s must be an integer.', $key),
                );
                continue;
            }

            $texy->config->$key = $optionValue;
        }
    }

    /**
     * @param mixed $value
     * @param array{
     *     error: list<array{code: string, message: string}>,
     *     warning: list<array{code: string, message: string}>
     * } $messages
     */
    private static function applyHtmlPolicy(
        Texy $texy,
        mixed $value,
        array &$messages,
    ): void {
        if (!is_array($value) || (array_is_list($value) && $value !== [])) {
            self::addError(
                $messages,
                'INVALID_HTML_POLICY',
                'htmlPolicy must be an object.',
            );

            return;
        }

        $knownOptions = [
            'allowedTags',
            'allowedClasses',
            'allowedStyles',
        ];

        foreach ($value as $key => $optionValue) {
            if (!is_string($key) || !in_array($key, $knownOptions, true)) {
                self::addWarning(
                    $messages,
                    'UNKNOWN_HTML_POLICY_OPTION',
                    sprintf('Unknown htmlPolicy option "%s" was ignored.', (string) $key),
                );

                continue;
            }

            if ($key === 'allowedTags') {
                if (is_bool($optionValue)) {
                    $texy->htmlPolicy->allowedTags = $optionValue;
                } elseif (is_array($optionValue)) {
                    $texy->htmlPolicy->allowedTags = self::validateAllowedTags(
                        $optionValue,
                        $messages,
                    );
                } else {
                    self::addError(
                        $messages,
                        'INVALID_HTML_POLICY_VALUE',
                        'htmlPolicy.allowedTags must be a boolean or object.',
                    );
                }

                continue;
            }

            if (is_bool($optionValue)) {
                if ($key === 'allowedClasses') {
                    $texy->htmlPolicy->allowedClasses = $optionValue;
                } else {
                    $texy->htmlPolicy->allowedStyles = $optionValue;
                }

                continue;
            }

            if (!is_array($optionValue)) {
                self::addError(
                    $messages,
                    'INVALID_HTML_POLICY_VALUE',
                    sprintf(
                        'htmlPolicy.%s must be a boolean or array.',
                        $key,
                    ),
                );

                continue;
            }

            $validated = self::validateStringList(
                $optionValue,
                'htmlPolicy.' . $key,
                $messages,
            );

            if ($key === 'allowedClasses') {
                $texy->htmlPolicy->allowedClasses = $validated;
            } else {
                $texy->htmlPolicy->allowedStyles = $validated;
            }
        }
    }

    /**
     * @param array<mixed, mixed> $value
     * @param array{
     *     error: list<array{code: string, message: string}>,
     *     warning: list<array{code: string, message: string}>
     * } $messages
     *
     * @return array<array<int, string>|bool|string>
     */
    private static function validateAllowedTags(
        array $value,
        array &$messages,
    ): array {
        $result = [];

        foreach ($value as $tag => $attrs) {
            if (!is_string($tag)) {
                self::addError(
                    $messages,
                    'INVALID_HTML_POLICY_TAG',
                    'htmlPolicy.allowedTags keys must be strings.',
                );

                continue;
            }

            if (is_bool($attrs) || is_string($attrs)) {
                $result[$tag] = $attrs;

                continue;
            }

            if (!is_array($attrs)) {
                self::addError(
                    $messages,
                    'INVALID_HTML_POLICY_TAG_VALUE',
                    sprintf(
                        'htmlPolicy.allowedTags["%s"] must be a boolean, string, or array.',
                        $tag,
                    ),
                );

                continue;
            }

            $list = [];

            foreach ($attrs as $attr) {
                if (!is_string($attr)) {
                    self::addError(
                        $messages,
                        'INVALID_HTML_POLICY_ATTRIBUTE',
                        sprintf(
                            'htmlPolicy.allowedTags["%s"] must contain only strings.',
                            $tag,
                        ),
                    );

                    continue;
                }

                $list[] = $attr;
            }

            $result[$tag] = $list;
        }

        return $result;
    }

    /**
     * @param array<mixed, mixed> $value
     * @param array{
     *     error: list<array{code: string, message: string}>,
     *     warning: list<array{code: string, message: string}>
     * } $messages
     *
     * @return list<string>
     */
    private static function validateStringList(
        array $value,
        string $path,
        array &$messages,
    ): array {
        $result = [];

        foreach ($value as $item) {
            if (!is_string($item)) {
                self::addError(
                    $messages,
                    'INVALID_HTML_POLICY_ITEM',
                    sprintf('%s must contain only strings.', $path),
                );

                continue;
            }

            $result[] = $item;
        }

        return $result;
    }

    /**
     * @param array{
     *     error: list<array{code: string, message: string}>,
     *     warning: list<array{code: string, message: string}>
     * } $messages
     */
    private static function addError(
        array &$messages,
        string $code,
        string $message,
    ): void {
        $messages['error'][] = [
            'code' => $code,
            'message' => $message,
        ];
    }

    /**
     * @param array{
     *     error: list<array{code: string, message: string}>,
     *     warning: list<array{code: string, message: string}>
     * } $messages
     */
    private static function addWarning(
        array &$messages,
        string $code,
        string $message,
    ): void {
        $messages['warning'][] = [
            'code' => $code,
            'message' => $message,
        ];
    }
}
