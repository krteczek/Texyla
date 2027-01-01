<?php

declare(strict_types=1);

namespace Texyla\Publish;

/**
 * Copies the library's public files (JS, CSS, icons, language packs) and
 * the endpoint into the application's public directory.
 *
 * Rules that protect the client's files:
 *  - writes only inside the target directory (e.g. `public/texyla/`),
 *  - a file is overwritten only if it is missing, identical, or unchanged
 *    since the last publishing (by the fingerprint in the manifest),
 *  - otherwise it remains unchanged and the new version is saved alongside
 *    as `*.new` (with `$force` it is overwritten),
 *  - files that the library no longer ships are deleted only if the user
 *    has not modified them,
 *  - nothing is written or deleted through a symlink: the target is first
 *    resolved to its real path, and a symlink inside the target stops the
 *    publishing,
 *  - foreign `*.new` files are neither overwritten nor deleted (Publisher
 *    records its own `*.new` files by fingerprint in the manifest),
 *  - writing is atomic (temporary file + rename), so an interruption does
 *    not leave a broken file.
 */
final class Publisher
{
    public const MANIFEST = '.texyla-manifest.json';

    public const ENDPOINT_FILE = 'texyla-endpoint.php';


    private const SOURCE_MAP_COMMENT = '/\n\/\/# sourceMappingURL=[^\n]*\n?$/';

    /**
     * @param string $libraryRoot the `Texyla/` directory inside the package
     * @param string $vendorDir the application's `vendor/` directory (for the
     *     path to the autoloader)
     * @param string $libraryVersion only an informational entry for the manifest
     */
    public function __construct(
        private readonly string $libraryRoot,
        private readonly string $vendorDir,
        private readonly string $libraryVersion = 'unknown',
    ) {
    }

    /**
     * @param list<string> $themes theme names; an empty list = all of them
     * @param bool $allIcons publish all icons, not only the used ones
     * @param list<string> $extraIcons names of additional icons (e.g. `Cup` =
     *     `icons-svg/Cup.svg`)
     *
     * @throws \InvalidArgumentException unknown theme
     * @throws \RuntimeException a file cannot be read or written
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
     * Path to the lock file for the given target. The lock lives outside
     * the target directory (in the system temporary directory) so that
     * --check mode does not have to create or change anything in the
     * target. The name is a deterministic fingerprint of the resolved
     * target path, so publishing and checking always use the same lock,
     * including the first publishing.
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
     * Lock for the whole publishing: regular publishing takes it
     * exclusively (a concurrent one fails immediately), checking (--check)
     * takes it shared (it waits for a running publishing). On an error
     * creating, opening or locking, it does not continue without
     * synchronization. The lock file is not deleted; deleting it would
     * open a race.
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
        // The types of existing paths are verified already while planning,
        // i.e. before the first write: otherwise --check would report a
        // directory in place of a file (or a file in place of the target)
        // as "would create" and publishing would end in a partial state.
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
                    // A foreign or user-modified .new is not overwritten.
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
                // A symlink replaced the file; the link target is neither
                // deleted nor read.
                $report->kept[] = $relative;

                continue;
            }

            if (!is_file($path)) {
                if (file_exists($path)) {
                    // A directory or a type other than a regular file
                    // replaced the obsolete file: it is not deleted and the
                    // manifest record remains, as with the symlink above.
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

        // A `*.new` from before that no longer makes sense (the file is
        // fine again). Only our own .new is deleted: recorded by
        // fingerprint in the manifest, or (an older manifest without the
        // record) identical to the current version of the file. A foreign
        // or modified .new remains.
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
     * Files that should be in the target: path inside the target => content.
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
        // The production copy has no reference to a source map, which we
        // do not publish.
        $files['texyla.js'] = preg_replace(self::SOURCE_MAP_COMMENT, "\n", $bundle) ?? $bundle;
        $files['texyla.png'] = $this->read($this->libraryRoot . '/texyla.png');

        // Brand assets (icon and banner, SVG and PNG) so the host site can
        // use them from the webroot. The directory may be missing in an
        // older package; then nothing extra is published.
        $assetsRoot = $this->libraryRoot . '/assets';
        if (is_dir($assetsRoot)) {
            foreach ($this->scan($assetsRoot, 'assets') as $relative => $path) {
                $files[$relative] = $this->read($path);
            }
        }

        // Human-editable toolbar settings. Published alongside texyla.js
        // so that the application can load it and pass it to the editor.
        $files['toolbar.json'] = $this->read($this->libraryRoot . '/config/toolbar.json');

        // Language packs and their generated index (see languageFiles()).
        $files += $this->languageFiles();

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
     * Language packs from the library's `lang/` directory and the generated
     * `lang/index.json` listing the available languages for the switch.
     *
     * Czech and English are baked into the editor bundle, so they are in
     * the index always; only further languages ship as `lang/<code>.json`
     * files. Only files named by a valid 2–3 letter code are taken over —
     * an `index.json` in the repository is ignored, the published one is
     * always generated here. The `lang/` directory may be missing entirely
     * (an older package); then only the index is published.
     *
     * A language pack the user added to the target by hand is a foreign
     * file: publishing neither deletes nor overwrites it, it only does not
     * appear in the index (the host application can list it explicitly via
     * the `data-lang-list` attribute).
     *
     * @return array<string, string>
     */
    private function languageFiles(): array
    {
        $files = [];
        $extra = [];
        $langRoot = $this->libraryRoot . '/lang';

        if (is_dir($langRoot)) {
            foreach ($this->listDirectory($langRoot) as $name) {
                if (preg_match('/^([a-z]{2,3})\.json$/', $name, $match) !== 1) {
                    continue;
                }

                $path = $langRoot . '/' . $name;

                if (!is_file($path)) {
                    continue;
                }

                $files['lang/' . $name] = $this->read($path);

                if ($match[1] !== 'cs' && $match[1] !== 'en') {
                    $extra[] = $match[1];
                }
            }
        }

        sort($extra);

        $files['lang/index.json'] = json_encode(
            ['format' => 1, 'languages' => ['cs', 'en', ...$extra]],
            JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR,
        ) . "\n";

        return $files;
    }

    /**
     * Icons to publish: the code's required icons, icons from the
     * library's toolbar, icons from the toolbar already lying in the
     * target (the client may have modified it), and icons requested via
     * `--icon`. Paths are relative to the theme folder.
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
     * The `icon` values of all buttons in toolbar.json. An unreadable or
     * broken file is skipped (the library alone then determines the icons).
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
     * The target must not contain `vendor/` or the library, and must not
     * be inside them: publishing belongs in a public directory, not in the
     * application's code.
     */
    private function assertSafeTarget(string $target): void
    {
        $vendor = self::resolvePath(self::normalize($this->vendorDir));
        $library = self::resolvePath(self::normalize($this->libraryRoot));

        // On Windows, paths are compared case-insensitively.
        // A directory prefix ends with exactly one slash: at a root (`/` or
        // `C:/`), simply appending another slash would create `//` and the
        // check would not recognize the root as a parent directory.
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
     * @return array<string, string> relative path => absolute path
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
     *         fingerprints from the last publishing, null = the manifest is
     *         missing or broken; dropped = the manifest contained invalid
     *         records that were discarded and the manifest should be
     *         rewritten into canonical form when publishing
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
     * A manifest key must be a canonical relative path. Neither a `.`
     * segment nor an empty segment (thus also `//` and a trailing `/`) is
     * allowed: `./texyla.js` would not be recognized as a requested file,
     * would pass as obsolete, and the file just published would be deleted.
     * Invalid keys are discarded when reading the manifest, just as `..`
     * and the like have been so far.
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
     * Names of directory entries sorted alphabetically, without `.` and `..`.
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
     * Atomic write: the content first goes into a temporary file in the
     * same directory and only then is renamed onto the target. An
     * interruption thus never leaves a broken target file, at most an
     * orphaned temporary one.
     *
     * If renaming over an existing file fails (Windows), the original
     * file is first moved to a backup and, on a further failure, moved
     * back — the original content is never deleted before a successful
     * replacement.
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

            // Windows may not allow renaming over an existing file.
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

            // Even restoring the backup failed: both files remain on disk
            // so that no content is lost.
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
     * Cleans up temporary files after an interrupted publishing. Only
     * those older than an hour are deleted, so as not to touch a file of
     * a publishing currently running. Backups (*.bak-*) are never deleted
     * automatically — they may be the only copy of the original content;
     * they are only reported.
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
     * Real path: the existing part is resolved via realpath (including
     * symlinks), the rest is appended lexically. A target given through a
     * symlink thus points to the resolved directory, and the checks apply
     * to it.
     */
    private static function resolvePath(string $path): string
    {
        $suffix = [];
        $current = $path;
        $links = 0;

        while (true) {
            // realpath() on Windows returns false for a symlink to a
            // directory, so the link is resolved manually via readlink().
            if (is_link($current)) {
                $linkTarget = readlink($current);

                if ($linkTarget !== false) {
                    $linkTarget = str_replace('\\', '/', $linkTarget);

                    if (
                        !str_starts_with($linkTarget, '/')
                        && preg_match('#^[A-Za-z]:/#', $linkTarget) !== 1
                    ) {
                        // A relative link target; UNC and the extended form
                        // (`//server/…`, `//?/…`) start with a slash, so they
                        // do not fall in here and normalize() preserves them.
                        $linkTarget = dirname($current) . '/' . $linkTarget;
                    }

                    if (++$links > 40) {
                        // A cyclic symlink; it is not resolved further.
                        return $path;
                    }

                    $current = self::normalize($linkTarget);

                    continue;
                }
            }

            $real = realpath($current);

            if ($real !== false) {
                // normalize() preserves the UNC prefix and converts the
                // extended form (`\\?\UNC\…`, `\\?\C:\…`) to a regular path;
                // a plain slash substitution would silently rewrite UNC.
                $resolved = self::normalize($real);

                return $suffix === []
                    ? $resolved
                    : rtrim($resolved, '/') . '/' . implode('/', array_reverse($suffix));
            }

            // It does not climb above the root of a UNC share (nor above a
            // drive root): dirname() would turn `//server/share` into
            // `//server` and then `/`, so a nonexistent share would
            // silently change into a local path. The unresolved path is
            // returned as it is.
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
     * No path component inside the target (including the target file)
     * may be a symlink; otherwise writing or deleting could end up outside
     * the target.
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
     * The target may be missing (it will be created), but an existing
     * target must be a directory, and so must the nearest existing parent
     * directory; a file in their place would make writing impossible only
     * in the middle of publishing.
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
     * Every existing parent directory of a requested file inside the
     * target must be a directory; a file in its place would make writing
     * impossible only in the middle of publishing. Symlinks have already
     * been rejected by assertNoSymlinks().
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
     * The path may be missing, but an existing one must be a regular
     * file; a directory (or another type) in place of a file must not be
     * reported as missing. The caller rejects symlinks beforehand.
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
     * Deletes a file and reports failure with an exception. It is called
     * before writing the manifest, so on failure the record on disk
     * remains and the deletion is repeated at the next publishing; the
     * report must not claim "removed" about a file that remained. A file
     * meanwhile deleted by someone else is not an error.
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
     * An absolute path with slashes and without `.`/`..`, without a
     * trailing slash (the roots `/` and `C:/` carry a slash). A Windows
     * UNC path (`\\server\share\…`) keeps the `//server/share` prefix and
     * `..` does not climb above the share; the extended form
     * (`\\?\UNC\…`, `\\?\C:\…`) is converted to a regular UNC or drive
     * path, respectively. UNC thus never silently changes into the local
     * path `/server/share/…`.
     */
    public static function normalize(string $path): string
    {
        $path = self::stripExtendedPrefix(str_replace('\\', '/', $path));

        if (!str_starts_with($path, '/') && preg_match('#^[A-Za-z]:/#', $path) !== 1) {
            $cwd = getcwd();
            $base = $cwd === false
                ? ''
                : self::stripExtendedPrefix(str_replace('\\', '/', $cwd));
            // The cwd root (`/`) must not form `//…` with a relative path;
            // that would then be read as a UNC prefix.
            $path = rtrim($base, '/') . '/' . $path;
        }

        $prefix = '';
        $minParts = 0;

        if (str_starts_with($path, '//')) {
            // UNC: the server and share form the root; `..` must not go
            // above it.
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
     * Removes the Windows extended path prefix (`\\?\`):
     * `\\?\UNC\server\share` is the UNC path `//server/share`, `\\?\C:\…`
     * is the drive path `C:/…`. The input already has slashes instead of
     * backslashes.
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
     * Path to the file `$toFile` relative to the directory `$fromDir`. For
     * different roots (another drive, another UNC share, UNC against a
     * local path) no relative path exists and the absolute path `$toFile`
     * is returned.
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
     * Splits an absolute path into the root and the rest: a drive (`C:`),
     * UNC (`//server/share` — server and share) or a local root (`/`). The
     * root is returned as a list of parts, the rest as a list of
     * components (for a file, including its name).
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
