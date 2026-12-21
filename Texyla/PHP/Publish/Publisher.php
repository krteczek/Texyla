<?php

declare(strict_types=1);

namespace Texyla\Publish;

/**
 * Zkopíruje veřejné soubory knihovny (JS, CSS, ikony) a endpoint do veřejného
 * adresáře aplikace.
 *
 * Pravidla, která chrání soubory klienta:
 *  - zapisuje se jen dovnitř cílového adresáře (např. `public/texyla/`),
 *  - soubor se přepíše jen tehdy, když chybí, je shodný, nebo se od minulé
 *    publikace nezměnil (podle otisku v manifestu),
 *  - jinak zůstane beze změny a nová verze se uloží vedle jako `*.new`
 *    (s `$force` se přepíše),
 *  - soubory, které knihovna už nedodává, se smažou jen když je uživatel
 *    neupravil,
 *  - přes symlink se nezapisuje ani nemaže: cíl se nejdřív rozřeší na
 *    skutečnou cestu a symlink uvnitř cíle publikaci zastaví,
 *  - cizí `*.new` soubory se nepřepisují ani nemažou (vlastní `*.new`
 *    si Publisher eviduje otiskem v manifestu),
 *  - zápis je atomický (dočasný soubor + přejmenování), takže přerušení
 *    nenechá rozbitý soubor.
 */
final class Publisher
{
    public const MANIFEST = '.texyla-manifest.json';

    public const ENDPOINT_FILE = 'texyla-endpoint.php';


    private const SOURCE_MAP_COMMENT = '/\n\/\/# sourceMappingURL=[^\n]*\n?$/';

    /**
     * @param string $libraryRoot adresář `Texyla/` uvnitř balíčku
     * @param string $vendorDir adresář `vendor/` aplikace (kvůli cestě k autoloaderu)
     * @param string $libraryVersion jen informativní údaj do manifestu
     */
    public function __construct(
        private readonly string $libraryRoot,
        private readonly string $vendorDir,
        private readonly string $libraryVersion = 'unknown',
    ) {
    }

    /**
     * @param list<string> $themes názvy motivů; prázdný seznam = všechny
     * @param bool $allIcons publikovat všechny ikony, ne jen používané
     * @param list<string> $extraIcons názvy dalších ikon (např. `Cup` = `icons-svg/Cup.svg`)
     *
     * @throws \InvalidArgumentException neznámý motiv
     * @throws \RuntimeException soubor nelze přečíst nebo zapsat
     */
    public function publish(
        string $targetDir,
        array $themes = [],
        bool $force = false,
        bool $checkOnly = false,
        bool $allIcons = false,
        array $extraIcons = [],
    ): PublishReport {
        $target = self::resolvePath(self::normalize($targetDir));
        $this->assertSafeTarget($target);

        $lock = $this->acquireLock($target, $checkOnly);

        try {
            return $this->publishLocked(
                $target,
                $themes,
                $force,
                $checkOnly,
                $allIcons,
                $extraIcons,
            );
        } finally {
            flock($lock, LOCK_UN);
            fclose($lock);
        }
    }

    /**
     * Cesta k souboru zámku pro daný cíl. Zámek leží mimo cílový
     * adresář (v systémovém dočasném adresáři), aby režim --check
     * nemusel v cíli nic vytvářet ani měnit. Název je deterministický
     * otisk rozřešené cesty cíle, takže publikace i kontrola vždy
     * používají tentýž zámek, včetně první publikace.
     */
    public static function lockPath(string $targetDir): string
    {
        $target = self::resolvePath(self::normalize($targetDir));

        if (DIRECTORY_SEPARATOR === '\\') {
            $target = strtolower($target);
        }

        return rtrim(sys_get_temp_dir(), '/\\')
            . DIRECTORY_SEPARATOR
            . 'texyla-publish-'
            . hash('sha256', $target)
            . '.lock';
    }

    /**
     * Zámek celé publikace: běžná publikace výhradní (souběžná selže
     * hned), kontrola (--check) sdílený (počká na běžící publikaci).
     * Při chybě vytvoření, otevření nebo zamykání se nepokračuje bez
     * synchronizace. Soubor zámku se nemaže; mazání by otevřelo závod.
     *
     * @return resource
     */
    private function acquireLock(string $target, bool $checkOnly)
    {
        $lockPath = self::lockPath($target);

        if (is_link($lockPath)) {
            throw new \RuntimeException(sprintf(
                'Refusing to use lock file through symlink "%s".',
                $lockPath,
            ));
        }

        $lock = @fopen($lockPath, 'cb');

        if ($lock === false) {
            throw new \RuntimeException(sprintf(
                'Cannot open lock file "%s".',
                $lockPath,
            ));
        }

        $operation = $checkOnly ? LOCK_SH : LOCK_EX | LOCK_NB;

        if (!flock($lock, $operation)) {
            fclose($lock);

            throw new \RuntimeException(sprintf(
                'Another publish is already running for "%s".',
                $target,
            ));
        }

        return $lock;
    }

    /**
     * @param list<string> $themes
     * @param list<string> $extraIcons
     */
    private function publishLocked(
        string $target,
        array $themes,
        bool $force,
        bool $checkOnly,
        bool $allIcons,
        array $extraIcons,
    ): PublishReport {
        // Typy existujících cest se ověří ještě při plánování, tedy
        // před prvním zápisem: adresář na místě souboru (nebo soubor
        // na místě cíle) jinak --check ohlásí jako „would create“
        // a publikace skončí částečným stavem.
        self::assertTargetDirectory($target);

        if (is_link($target . '/' . self::MANIFEST)) {
            throw new \RuntimeException(sprintf(
                'Refusing to publish through symlink "%s".',
                $target . '/' . self::MANIFEST,
            ));
        }

        self::assertRegularFileOrMissing($target . '/' . self::MANIFEST);

        $report = new PublishReport();
        $desired = $this->desiredFiles($themes, $target, $allIcons, $extraIcons, $report);
        $previous = $this->readManifest($target);

        if ($previous === null && is_file($target . '/' . self::MANIFEST)) {
            $report->warnings[] = self::MANIFEST . ' is unreadable; every differing file is treated as modified.';
        }

        $known = $previous['files'] ?? [];
        $knownConflicts = $previous['conflicts'] ?? [];
        $manifest = $known;
        $manifestConflicts = [];
        $writes = [];

        ksort($desired);

        foreach ($desired as $relative => $content) {
            self::assertNoSymlinks($target, $relative);
            self::assertParentDirectories($target, $relative);
            $path = $target . '/' . $relative;
            self::assertRegularFileOrMissing($path);
            $hash = hash('sha256', $content);

            if (!is_file($path)) {
                $writes[$relative] = $content;
                $report->created[] = $relative;
                $manifest[$relative] = $hash;

                continue;
            }

            $current = $this->read($path);
            $currentHash = hash('sha256', $current);

            if ($currentHash === $hash) {
                $report->unchanged[] = $relative;
                $manifest[$relative] = $hash;

                continue;
            }

            $untouched = isset($known[$relative]) && $known[$relative] === $currentHash;

            if ($untouched || $force) {
                $writes[$relative] = $content;
                $report->updated[] = $relative;
                $manifest[$relative] = $hash;

                continue;
            }

            $report->conflicts[] = $relative;

            $newRelative = $relative . '.new';
            self::assertNoSymlinks($target, $newRelative);
            $newPath = $target . '/' . $newRelative;
            self::assertRegularFileOrMissing($newPath);

            if (is_file($newPath)) {
                $existingHash = hash('sha256', $this->read($newPath));

                if (
                    $existingHash !== $hash
                    && ($knownConflicts[$relative] ?? null) !== $existingHash
                ) {
                    // Cizí nebo uživatelem upravený .new se nepřepisuje.
                    $report->warnings[] = sprintf(
                        '%s already exists and was not created by Texyla; it was left alone.',
                        $newRelative,
                    );

                    continue;
                }
            }

            $writes[$newRelative] = $content;
            $manifestConflicts[$relative] = $hash;
        }

        $removals = [];

        foreach ($known as $relative => $recorded) {
            if (isset($desired[$relative])) {
                continue;
            }

            $directory = dirname($relative);

            if ($directory !== '.') {
                self::assertNoSymlinks($target, $directory);
            }

            $path = $target . '/' . $relative;

            if (is_link($path)) {
                // Soubor nahradil symlink; cíl odkazu se nemaže ani nečte.
                $report->kept[] = $relative;

                continue;
            }

            if (!is_file($path)) {
                if (file_exists($path)) {
                    // Zaniklý soubor nahradil adresář nebo jiný typ
                    // než běžný soubor: nemaže se a záznam v manifestu
                    // zůstává, stejně jako u symlinku výše.
                    $report->kept[] = $relative;
                } else {
                    unset($manifest[$relative]);
                }

                continue;
            }

            if (hash('sha256', $this->read($path)) === $recorded) {
                $removals[] = $relative;
                $report->removed[] = $relative;
                unset($manifest[$relative]);

                continue;
            }

            $report->kept[] = $relative;
        }

        if (!$checkOnly) {
            $this->apply(
                $target,
                $writes,
                $removals,
                $manifest,
                $manifestConflicts,
                $previous,
                $report,
            );
        }

        return $report;
    }

    /**
     * @param array<string, string> $writes
     * @param list<string> $removals
     * @param array<string, string> $manifest
     * @param array<string, string> $manifestConflicts
     * @param array{files: array<string, string>, conflicts: array<string, string>, dropped: bool}|null $previous
     */
    private function apply(
        string $target,
        array $writes,
        array $removals,
        array $manifest,
        array $manifestConflicts,
        ?array $previous,
        PublishReport $report,
    ): void {
        $this->cleanOrphanedTemporaryFiles($target, $report);

        foreach ($writes as $relative => $content) {
            $this->write($target . '/' . $relative, $content);
        }

        // `*.new` z minula, které už nemá smysl (soubor je zase v pořádku).
        // Maže se jen vlastní .new: evidovaný otiskem v manifestu, případně
        // (starší manifest bez evidence) shodný s aktuální verzí souboru.
        // Cizí nebo upravený .new zůstává.
        $knownConflicts = $previous['conflicts'] ?? [];

        foreach ([...$report->created, ...$report->updated, ...$report->unchanged] as $relative) {
            $stale = $target . '/' . $relative . '.new';

            if (!is_file($stale) || is_link($stale)) {
                continue;
            }

            $expected = $knownConflicts[$relative] ?? $manifest[$relative] ?? null;

            if ($expected !== null && hash('sha256', $this->read($stale)) === $expected) {
                $this->deleteFile($stale);
            } else {
                $report->warnings[] = sprintf(
                    '%s was not created by Texyla or was modified; it was left alone.',
                    $relative . '.new',
                );
            }
        }

        foreach ($removals as $relative) {
            $path = $target . '/' . $relative;

            if (is_file($path) && !is_link($path)) {
                $this->deleteFile($path);
            }

            $this->pruneEmptyDirectories(dirname($path), $target);
        }

        $before = $previous ?? ['files' => [], 'conflicts' => [], 'dropped' => false];
        ksort($before['files']);
        ksort($before['conflicts']);
        ksort($manifest);
        ksort($manifestConflicts);

        $data = ['format' => 1, 'library' => $this->libraryVersion, 'files' => $manifest];

        if ($manifestConflicts !== []) {
            $data['conflicts'] = $manifestConflicts;
        }

        if (
            $manifest !== $before['files']
            || $manifestConflicts !== $before['conflicts']
            || $before['dropped']
            || !is_file($target . '/' . self::MANIFEST)
        ) {
            $this->write(
                $target . '/' . self::MANIFEST,
                json_encode(
                    $data,
                    JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR,
                ) . "\n",
            );
        }
    }

    /**
     * Soubory, které mají v cíli být: cesta uvnitř cíle => obsah.
     *
     * @param list<string> $themes
     * @param list<string> $extraIcons
     *
     * @return array<string, string>
     */
    private function desiredFiles(
        array $themes,
        string $target,
        bool $allIcons,
        array $extraIcons,
        PublishReport $report,
    ): array {
        $files = [];

        $bundle = $this->read($this->libraryRoot . '/Js/texyla.js');
        // Produkční kopie nemá odkaz na source mapu, kterou nepublikujeme.
        $files['texyla.js'] = preg_replace(self::SOURCE_MAP_COMMENT, "\n", $bundle) ?? $bundle;
        $files['texyla.png'] = $this->read($this->libraryRoot . '/texyla.png');

        // Lidsky editovatelné nastavení toolbaru. Publikuje se vedle
        // texyla.js, aby ho aplikace mohla načíst a předat do editoru.
        $files['toolbar.json'] = $this->read($this->libraryRoot . '/config/toolbar.json');

        $themesRoot = $this->libraryRoot . '/themes';
        $available = [];

        foreach ($this->listDirectory($themesRoot) as $name) {
            if ($name !== '.' && $name !== '..' && is_dir($themesRoot . '/' . $name)) {
                $available[] = $name;
            }
        }

        foreach ($themes as $theme) {
            if (!in_array($theme, $available, true)) {
                throw new \InvalidArgumentException(sprintf(
                    'Unknown theme "%s". Available themes: %s.',
                    $theme,
                    implode(', ', $available),
                ));
            }
        }

        $needed = $allIcons ? null : $this->neededIcons($target, $extraIcons);
        $existingIcons = [];

        foreach ($available as $theme) {
            if ($themes !== [] && !in_array($theme, $themes, true)) {
                continue;
            }

            $prefix = 'themes/' . $theme . '/';

            foreach ($this->scan($themesRoot . '/' . $theme, rtrim($prefix, '/')) as $relative => $path) {
                $inside = substr($relative, strlen($prefix));

                if (str_starts_with($inside, 'icons-svg/') || str_starts_with($inside, 'icons/')) {
                    $existingIcons[$inside] = true;

                    if ($needed !== null && !isset($needed[$inside])) {
                        ++$report->iconsSkipped;

                        continue;
                    }

                    ++$report->iconsPublished;
                }

                $files[$relative] = $this->read($path);
            }
        }

        foreach ($extraIcons as $name) {
            if (!isset($existingIcons['icons-svg/' . $name . '.svg'])) {
                throw new \InvalidArgumentException(sprintf('Unknown icon "%s".', $name));
            }
        }

        $files[self::ENDPOINT_FILE] = $this->endpoint($target);

        return $files;
    }

    /**
     * Ikony, které se mají publikovat: povinné ikony kódu, ikony z toolbaru
     * knihovny, ikony z toolbaru, který už leží v cíli (klient ho mohl upravit),
     * a ikony vyžádané přes `--icon`. Cesty jsou vůči složce motivu.
     *
     * @param list<string> $extraIcons
     *
     * @return array<string, true>
     */
    private function neededIcons(string $target, array $extraIcons): array
    {
        $needed = [];
        $required = $this->read($this->libraryRoot . '/config/required-icons.json');

        try {
            $decoded = json_decode($required, true, 8, JSON_THROW_ON_ERROR);
        } catch (\JsonException) {
            throw new \RuntimeException('The file config/required-icons.json is not valid JSON.');
        }

        if (is_array($decoded) && isset($decoded['icons']) && is_array($decoded['icons'])) {
            foreach ($decoded['icons'] as $icon) {
                if (is_string($icon) && $icon !== '') {
                    $needed[$icon] = true;
                }
            }
        }

        foreach ($this->iconsFromToolbar($this->read($this->libraryRoot . '/config/toolbar.json')) as $icon) {
            $needed[$icon] = true;
        }

        $custom = $target . '/toolbar.json';

        if (is_link($custom)) {
            throw new \RuntimeException(sprintf(
                'Refusing to publish through symlink "%s".',
                $custom,
            ));
        }

        if (is_file($custom)) {
            foreach ($this->iconsFromToolbar($this->read($custom)) as $icon) {
                $needed[$icon] = true;
            }
        }

        foreach ($extraIcons as $name) {
            $needed['icons-svg/' . $name . '.svg'] = true;
        }

        return $needed;
    }

    /**
     * Hodnoty `icon` všech tlačítek v toolbar.json. Nečitelný nebo rozbitý
     * soubor se přeskočí (ikony pak určuje jen knihovna).
     *
     * @return list<string>
     */
    private function iconsFromToolbar(string $json): array
    {
        try {
            $data = json_decode($json, true, 16, JSON_THROW_ON_ERROR);
        } catch (\JsonException) {
            return [];
        }

        if (!is_array($data) || !isset($data['buttons']) || !is_array($data['buttons'])) {
            return [];
        }

        $icons = [];

        foreach ($data['buttons'] as $button) {
            if (is_array($button) && isset($button['icon']) && is_string($button['icon']) && $button['icon'] !== '') {
                $icons[] = $button['icon'];
            }
        }

        return $icons;
    }

    /**
     * Cíl nesmí obsahovat `vendor/` ani knihovnu a nesmí být uvnitř nich:
     * publikace patří do veřejného adresáře, ne do kódu aplikace.
     */
    private function assertSafeTarget(string $target): void
    {
        $vendor = self::resolvePath(self::normalize($this->vendorDir));
        $library = self::resolvePath(self::normalize($this->libraryRoot));

        // Na Windows se cesty porovnávají bez ohledu na velikost písmen.
        // Prefix adresáře končí právě jedním lomítkem: u kořene (`/` i
        // `C:/`) by prosté připojení dalšího lomítka vytvořilo `//`
        // a kontrola by kořen jako nadřazený adresář nepoznala.
        $prefix = static fn (string $path): string => rtrim(
            DIRECTORY_SEPARATOR === '\\' ? strtolower($path) : $path,
            '/',
        ) . '/';

        foreach ([$vendor, $library] as $protected) {
            if (
                str_starts_with($prefix($target), $prefix($protected))
                || str_starts_with($prefix($protected), $prefix($target))
            ) {
                throw new \InvalidArgumentException(sprintf(
                    'The target directory "%s" must not contain or be inside "%s".',
                    $target,
                    $protected,
                ));
            }
        }
    }

    private function endpoint(string $target): string
    {
        $stub = $this->read($this->libraryRoot . '/stubs/texyla-endpoint.php.stub');
        $autoload = self::resolvePath(self::normalize($this->vendorDir)) . '/autoload.php';
        $relative = self::relativePath($target, $autoload);

        $expression = $relative === $autoload
            ? var_export($autoload, true)
            : '__DIR__ . ' . var_export('/' . $relative, true);

        return str_replace('{{AUTOLOAD}}', $expression, $stub);
    }

    /**
     * @return array<string, string> relativní cesta => absolutní cesta
     */
    private function scan(string $directory, string $prefix): array
    {
        $result = [];
        foreach ($this->listDirectory($directory) as $item) {
            $path = $directory . '/' . $item;

            if (is_dir($path)) {
                $result += $this->scan($path, $prefix . '/' . $item);
            } else {
                $result[$prefix . '/' . $item] = $path;
            }
        }

        return $result;
    }

    /**
     * @return array{files: array<string, string>, conflicts: array<string, string>, dropped: bool}|null
     *         otisky z minulé publikace, null = manifest chybí nebo je rozbitý;
     *         dropped = manifest obsahoval neplatné záznamy, které se zahodily
     *         a manifest se má při publikaci přepsat do kanonického tvaru
     */
    private function readManifest(string $target): ?array
    {
        $path = $target . '/' . self::MANIFEST;

        if (!is_file($path)) {
            return null;
        }

        try {
            $data = json_decode($this->read($path), true, 8, JSON_THROW_ON_ERROR);
        } catch (\JsonException) {
            return null;
        }

        if (!is_array($data) || !isset($data['files']) || !is_array($data['files'])) {
            return null;
        }

        $files = [];

        foreach ($data['files'] as $relative => $hash) {
            if (is_string($relative) && is_string($hash) && self::isSafeRelativePath($relative)) {
                $files[$relative] = $hash;
            }
        }

        $conflicts = [];

        if (isset($data['conflicts']) && is_array($data['conflicts'])) {
            foreach ($data['conflicts'] as $relative => $hash) {
                if (is_string($relative) && is_string($hash) && self::isSafeRelativePath($relative)) {
                    $conflicts[$relative] = $hash;
                }
            }
        }

        $dropped = count($files) !== count($data['files'])
            || (isset($data['conflicts'])
                && (!is_array($data['conflicts'])
                    || count($conflicts) !== count($data['conflicts'])));

        return ['files' => $files, 'conflicts' => $conflicts, 'dropped' => $dropped];
    }

    /**
     * Klíč manifestu musí být kanonická relativní cesta. Segment `.`
     * ani prázdný segment (tedy i `//` a koncové `/`) se nepřipouští:
     * `./texyla.js` by se nepoznal jako žádaný soubor, prošel by jako
     * zaniklý a právě publikovaný soubor by se smazal. Neplatné klíče
     * se při čtení manifestu zahazují, stejně jako dosud `..` a spol.
     */
    private static function isSafeRelativePath(string $path): bool
    {
        if ($path === '' || str_contains($path, '\\') || str_contains($path, ':')) {
            return false;
        }

        foreach (explode('/', $path) as $segment) {
            if ($segment === '' || $segment === '.' || $segment === '..') {
                return false;
            }
        }

        return true;
    }

    /**
     * Názvy položek adresáře seřazené podle abecedy, bez `.` a `..`.
     *
     * @return list<string>
     */
    private function listDirectory(string $directory): array
    {
        $items = scandir($directory);

        if ($items === false) {
            throw new \RuntimeException(sprintf('Cannot read directory "%s".', $directory));
        }

        return array_values(array_diff($items, ['.', '..']));
    }

    private function read(string $path): string
    {
        $content = @file_get_contents($path);

        if ($content === false) {
            throw new \RuntimeException(sprintf('Cannot read file "%s".', $path));
        }

        return $content;
    }

    /**
     * Atomický zápis: obsah jde nejdřív do dočasného souboru ve stejném
     * adresáři a teprve pak se přejmenuje na cíl. Přerušení tak nikdy
     * nenechá rozbitý cílový soubor, nanejvýš osiřelý dočasný.
     *
     * Když přejmenování přes existující soubor selže (Windows), původní
     * soubor se nejdřív přesune do zálohy a při dalším selhání se vrátí
     * zpět – původní obsah se nikdy nemaže před úspěšným nahrazením.
     */
    private function write(string $path, string $content): void
    {
        $directory = dirname($path);

        if (!is_dir($directory) && !@mkdir($directory, 0775, true) && !is_dir($directory)) {
            throw new \RuntimeException(sprintf('Cannot create directory "%s".', $directory));
        }

        $temporary = $path . '.tmp-' . bin2hex(random_bytes(6));
        $preserveTemporary = false;

        try {
            $handle = @fopen($temporary, 'wb');

            if ($handle === false) {
                throw new \RuntimeException(sprintf('Cannot write file "%s".', $path));
            }

            try {
                flock($handle, LOCK_EX);
                $written = 0;
                $length = strlen($content);

                while ($written < $length) {
                    $chunk = @fwrite($handle, substr($content, $written));

                    if ($chunk === false || $chunk === 0) {
                        throw new \RuntimeException(sprintf('Cannot write file "%s".', $path));
                    }

                    $written += $chunk;
                }

                fflush($handle);

                if (function_exists('fsync')) {
                    @fsync($handle);
                }
            } finally {
                fclose($handle);
            }

            if (is_file($path)) {
                $permissions = @fileperms($path);

                if ($permissions !== false) {
                    @chmod($temporary, $permissions & 0777);
                }
            }

            if (@rename($temporary, $path)) {
                return;
            }

            if (!is_file($path)) {
                throw new \RuntimeException(sprintf('Cannot write file "%s".', $path));
            }

            // Windows přejmenování přes existující soubor nemusí povolit.
            $backup = $path . '.bak-' . bin2hex(random_bytes(6));

            if (!@rename($path, $backup)) {
                throw new \RuntimeException(sprintf('Cannot write file "%s".', $path));
            }

            $moved = @rename($temporary, $path);

            if ($moved) {
                @unlink($backup);

                return;
            }

            $restored = @rename($backup, $path);

            if ($restored) {
                throw new \RuntimeException(sprintf('Cannot write file "%s".', $path));
            }

            // Ani návrat zálohy nevyšel: oba soubory zůstávají na disku,
            // aby se žádný obsah neztratil.
            $preserveTemporary = true;

            throw new \RuntimeException(sprintf(
                'Cannot write file "%s"; the original was kept as "%s" and the new version as "%s".',
                $path,
                $backup,
                $temporary,
            ));
        } catch (\Throwable $e) {
            if (!$preserveTemporary && is_file($temporary)) {
                @unlink($temporary);
            }

            throw $e;
        }
    }

    /**
     * Uklidí dočasné soubory po přerušené publikaci. Mažou se jen starší
     * než hodinu, aby se nesahalo na soubor právě běžící publikace.
     * Zálohy (*.bak-*) se nikdy nemažou automaticky – můžou být jedinou
     * kopií původního obsahu; jen se na ně upozorní.
     */
    private function cleanOrphanedTemporaryFiles(string $target, PublishReport $report): void
    {
        if (!is_dir($target)) {
            return;
        }

        $iterator = new \RecursiveIteratorIterator(
            new \RecursiveCallbackFilterIterator(
                new \RecursiveDirectoryIterator(
                    $target,
                    \FilesystemIterator::SKIP_DOTS,
                ),
                static fn (\SplFileInfo $file): bool => !$file->isLink(),
            ),
        );

        foreach ($iterator as $file) {
            if (!$file instanceof \SplFileInfo || !$file->isFile()) {
                continue;
            }

            $name = $file->getFilename();

            if (preg_match('/\.bak-[0-9a-f]{12}$/', $name) === 1) {
                $report->warnings[] = sprintf(
                    'Backup file "%s" from an interrupted publish was left alone.',
                    $file->getPathname(),
                );

                continue;
            }

            if (
                preg_match('/\.tmp-[0-9a-f]{12}$/', $name) === 1
                && $file->getMTime() < time() - 3600
            ) {
                @unlink($file->getPathname());
            }
        }
    }

    /**
     * Skutečná cesta: existující část se rozřeší přes realpath (včetně
     * symlinků), zbytek se připojí lexikálně. Cíl zadaný přes symlink
     * tak míří na rozřešený adresář a kontroly platí pro něj.
     */
    private static function resolvePath(string $path): string
    {
        $suffix = [];
        $current = $path;
        $links = 0;

        while (true) {
            // realpath() na Windows pro symlink na adresář vrací false,
            // proto se odkaz rozřeší ručně přes readlink().
            if (is_link($current)) {
                $linkTarget = readlink($current);

                if ($linkTarget !== false) {
                    $linkTarget = str_replace('\\', '/', $linkTarget);

                    if (
                        !str_starts_with($linkTarget, '/')
                        && preg_match('#^[A-Za-z]:/#', $linkTarget) !== 1
                    ) {
                        // Relativní cíl odkazu; UNC i rozšířený tvar
                        // (`//server/…`, `//?/…`) začínají lomítkem,
                        // takže sem nespadnou a normalize() je zachová.
                        $linkTarget = dirname($current) . '/' . $linkTarget;
                    }

                    if (++$links > 40) {
                        // Cyklický symlink; dál se nerozřešuje.
                        return $path;
                    }

                    $current = self::normalize($linkTarget);

                    continue;
                }
            }

            $real = realpath($current);

            if ($real !== false) {
                // normalize() zachová UNC prefix a rozšířený tvar
                // (`\\?\UNC\…`, `\\?\C:\…`) převede na běžnou cestu;
                // prostá záměna lomítek by UNC tiše přepsala.
                $resolved = self::normalize($real);

                return $suffix === []
                    ? $resolved
                    : rtrim($resolved, '/') . '/' . implode('/', array_reverse($suffix));
            }

            // Nad kořen UNC sdílení (ani nad kořen disku) se nestoupá:
            // dirname() by z `//server/share` udělal `//server` a dál
            // `/`, takže neexistující sdílení by se tiše změnilo na
            // lokální cestu. Nerozřešená cesta se vrátí tak, jak je.
            if (preg_match('#^(//[^/]+(/[^/]+)?|[A-Za-z]:/)$#', $current) === 1) {
                return $path;
            }

            $parent = dirname($current);

            if ($parent === $current) {
                return $path;
            }

            $suffix[] = basename($current);
            $current = $parent;
        }
    }

    /**
     * Žádná složka cesty uvnitř cíle (včetně cílového souboru) nesmí být
     * symlink; jinak by zápis nebo mazání mohlo skončit mimo cíl.
     */
    private static function assertNoSymlinks(string $target, string $relative): void
    {
        $path = $target;

        foreach (explode('/', $relative) as $part) {
            $path .= '/' . $part;

            if (is_link($path)) {
                throw new \RuntimeException(sprintf(
                    'Refusing to publish through symlink "%s".',
                    $path,
                ));
            }
        }
    }

    /**
     * Cíl smí chybět (vytvoří se), ale existující cíl musí být adresář
     * a nejbližší existující nadřazený adresář také; soubor na jejich
     * místě by zápis znemožnil až uprostřed publikace.
     */
    private static function assertTargetDirectory(string $target): void
    {
        if (file_exists($target) && !is_dir($target)) {
            throw new \RuntimeException(sprintf(
                'Cannot publish: target "%s" exists and is not a directory.',
                $target,
            ));
        }

        $ancestor = dirname($target);

        while (!file_exists($ancestor) && !is_link($ancestor)) {
            $parent = dirname($ancestor);

            if (
                $parent === $ancestor
                || preg_match('#^(//[^/]+(/[^/]+)?|[A-Za-z]:/)$#', $ancestor) === 1
            ) {
                return;
            }

            $ancestor = $parent;
        }

        if (!is_dir($ancestor)) {
            throw new \RuntimeException(sprintf(
                'Cannot publish: "%s" exists and is not a directory.',
                $ancestor,
            ));
        }
    }

    /**
     * Každý existující nadřazený adresář žádaného souboru uvnitř cíle
     * musí být adresář; soubor na jeho místě by zápis znemožnil až
     * uprostřed publikace. Symlinky už odmítl assertNoSymlinks().
     */
    private static function assertParentDirectories(string $target, string $relative): void
    {
        $parts = explode('/', $relative);
        array_pop($parts);
        $path = $target;

        foreach ($parts as $part) {
            $path .= '/' . $part;

            if (file_exists($path) && !is_dir($path)) {
                throw new \RuntimeException(sprintf(
                    'Cannot publish: "%s" exists and is not a directory.',
                    $path,
                ));
            }
        }
    }

    /**
     * Cesta smí chybět, ale existující musí být běžný soubor; adresář
     * (nebo jiný typ) na místě souboru se nesmí hlásit jako chybějící.
     * Symlinky volající odmítá předem.
     */
    private static function assertRegularFileOrMissing(string $path): void
    {
        if (file_exists($path) && !is_file($path)) {
            throw new \RuntimeException(sprintf(
                'Cannot publish: "%s" exists and is not a regular file.',
                $path,
            ));
        }
    }

    /**
     * Smaže soubor a selhání ohlásí výjimkou. Volá se před zápisem
     * manifestu, takže při selhání záznam na disku zůstane a mazání
     * se při další publikaci zopakuje; report nesmí tvrdit „removed“
     * o souboru, který zůstal. Soubor mezitím smazaný někým jiným
     * chybou není.
     */
    private function deleteFile(string $path): void
    {
        if (!@unlink($path) && is_file($path)) {
            throw new \RuntimeException(sprintf('Cannot delete file "%s".', $path));
        }
    }

    private function pruneEmptyDirectories(string $directory, string $stopAt): void
    {
        while (
            $directory !== $stopAt
            && str_starts_with($directory, $stopAt . '/')
            && is_dir($directory)
            && !is_link($directory)
        ) {
            if ($this->listDirectory($directory) !== [] || !@rmdir($directory)) {
                return;
            }

            $directory = dirname($directory);
        }
    }

    /**
     * Absolutní cesta s lomítky a bez `.`/`..`, bez koncového lomítka
     * (kořeny `/` a `C:/` lomítko nesou). Windows UNC cesta
     * (`\\server\share\…`) si zachová prefix `//server/share` a `..`
     * nad sdílení nevystoupá; rozšířený tvar (`\\?\UNC\…`, `\\?\C:\…`)
     * se převede na běžnou UNC, resp. diskovou cestu. UNC se tak nikdy
     * tiše nezmění na lokální cestu `/server/share/…`.
     */
    public static function normalize(string $path): string
    {
        $path = self::stripExtendedPrefix(str_replace('\\', '/', $path));

        if (!str_starts_with($path, '/') && preg_match('#^[A-Za-z]:/#', $path) !== 1) {
            $cwd = getcwd();
            $base = $cwd === false
                ? ''
                : self::stripExtendedPrefix(str_replace('\\', '/', $cwd));
            // Kořen cwd (`/`) nesmí s relativní cestou vytvořit `//…`,
            // to by se dál četlo jako UNC prefix.
            $path = rtrim($base, '/') . '/' . $path;
        }

        $prefix = '';
        $minParts = 0;

        if (str_starts_with($path, '//')) {
            // UNC: server a sdílení tvoří kořen, `..` nad něj nesmí.
            $prefix = '//';
            $minParts = 2;
            $path = substr($path, 2);
        } elseif (preg_match('#^([A-Za-z]:)(/.*)?$#', $path, $match) === 1) {
            $prefix = $match[1] . '/';
            $path = $match[2] ?? '/';
        } else {
            $prefix = '/';
        }

        $parts = [];

        foreach (explode('/', $path) as $part) {
            if ($part === '' || $part === '.') {
                continue;
            }

            if ($part === '..') {
                if (count($parts) > $minParts) {
                    array_pop($parts);
                }

                continue;
            }

            $parts[] = $part;
        }

        return $prefix . implode('/', $parts);
    }

    /**
     * Windows rozšířený prefix cesty (`\\?\`) odstraní: `\\?\UNC\server\share`
     * je UNC cesta `//server/share`, `\\?\C:\…` disková cesta `C:/…`.
     * Vstup už má lomítka místo zpětných.
     */
    private static function stripExtendedPrefix(string $path): string
    {
        if (preg_match('#^//\?/UNC/#i', $path) === 1) {
            return '//' . substr($path, 8);
        }

        if (str_starts_with($path, '//?/')) {
            return substr($path, 4);
        }

        return $path;
    }

    /**
     * Cesta k souboru `$toFile` vzhledem k adresáři `$fromDir`. Pro různé
     * kořeny (jiný disk, jiné UNC sdílení, UNC proti lokální cestě)
     * relativní cesta neexistuje a vrací se absolutní cesta `$toFile`.
     */
    public static function relativePath(string $fromDir, string $toFile): string
    {
        $same = static fn (string $a, string $b): bool => DIRECTORY_SEPARATOR === '\\'
            ? strcasecmp($a, $b) === 0
            : $a === $b;

        [$fromRoot, $from] = self::splitRoot($fromDir);
        [$toRoot, $to] = self::splitRoot($toFile);

        if (
            count($fromRoot) !== count($toRoot)
            || array_filter(
                $fromRoot,
                static fn (string $part, int $i): bool => !$same($part, $toRoot[$i]),
                ARRAY_FILTER_USE_BOTH,
            ) !== []
        ) {
            return $toFile;
        }

        $common = 0;

        while (
            $common < count($from)
            && $common < count($to) - 1
            && $same($from[$common], $to[$common])
        ) {
            ++$common;
        }

        return implode('/', [
            ...array_fill(0, count($from) - $common, '..'),
            ...array_slice($to, $common),
        ]);
    }

    /**
     * Rozdělí absolutní cestu na kořen a zbytek: disk (`C:`), UNC
     * (`//server/share` — server a sdílení) nebo lokální kořen (`/`).
     * Kořen se vrací jako seznam částí, zbytek jako seznam složek
     * (u souboru včetně jeho názvu).
     *
     * @return array{list<string>, list<string>}
     */
    private static function splitRoot(string $path): array
    {
        $parts = array_values(array_filter(
            explode('/', $path),
            static fn (string $s): bool => $s !== '',
        ));

        if (str_starts_with($path, '//')) {
            return [array_slice($parts, 0, 2), array_slice($parts, 2)];
        }

        if (isset($parts[0]) && preg_match('#^[A-Za-z]:$#', $parts[0]) === 1) {
            return [[$parts[0]], array_slice($parts, 1)];
        }

        return [[], $parts];
    }
}
