<?php

declare(strict_types=1);

/**
 * Overrides of functions in the Publisher namespace for injecting real failures
 * (writing, renaming, restoring a backup, deleting). Without a hook set, they
 * delegate to the real functions. Deletion is simulated with a hook because
 * a read-only directory does not stop a run as root.
 */

namespace Texyla\Publish;

use Texyla\Tests\Publish\FaultInjection;

/** @phpstan-impure */
function rename(string $from, string $to): bool
{
    $hook = FaultInjection::$renameHook;

    if ($hook !== null) {
        $result = $hook($from, $to);

        if ($result !== null) {
            return $result;
        }
    }

    return \rename($from, $to);
}

/**
 * @param resource $handle
 * @param int<0, max>|null $length
 * @phpstan-impure
 */
function fwrite($handle, string $data, ?int $length = null): int|false
{
    $hook = FaultInjection::$fwriteHook;

    if ($hook !== null) {
        $result = $hook($handle, $data);

        if ($result !== null) {
            return $result;
        }
    }

    return $length === null ? \fwrite($handle, $data) : \fwrite($handle, $data, $length);
}

/** @phpstan-impure */
function unlink(string $path): bool
{
    $hook = FaultInjection::$unlinkHook;

    if ($hook !== null) {
        $result = $hook($path);

        if ($result !== null) {
            return $result;
        }
    }

    return \unlink($path);
}

namespace Texyla\Tests\Publish;

use Texyla\Publish\Publisher;

/** Hooks for injecting failures into the Publisher; null = real behavior. */
final class FaultInjection
{
    /** @var (\Closure(string, string): ?bool)|null */
    public static ?\Closure $renameHook = null;

    /** @var (\Closure(resource, string): (int|false|null))|null */
    public static ?\Closure $fwriteHook = null;

    /** @var (\Closure(string): ?bool)|null */
    public static ?\Closure $unlinkHook = null;

    public static function reset(): void
    {
        self::$renameHook = null;
        self::$fwriteHook = null;
        self::$unlinkHook = null;
    }
}

final class PublisherTest extends PublishTestCase
{
    private function publisher(): Publisher
    {
        return new Publisher($this->libraryRoot(), $this->vendorDir(), 'test');
    }

    /**
     * A minimal copy of the library in the temporary project, so a test can
     * add language packs (or omit the `lang/` directory) without touching
     * the repository. Only what publishing reads is created.
     */
    private function libraryCopy(): string
    {
        $root = $this->project . '/library';

        mkdir($root . '/Js', 0775, true);
        mkdir($root . '/config', 0775, true);
        mkdir($root . '/themes/light', 0775, true);
        mkdir($root . '/stubs', 0775, true);

        file_put_contents($root . '/Js/texyla.js', "// bundle\n");
        file_put_contents($root . '/texyla.png', 'png');
        mkdir($root . '/assets', 0775, true);
        file_put_contents($root . '/assets/icon.svg', '<svg/>');
        file_put_contents($root . '/config/toolbar.json', '{"buttons":[]}');
        file_put_contents($root . '/config/required-icons.json', '{"icons":[]}');
        file_put_contents($root . '/themes/light/theme.css', "/* theme */\n");
        file_put_contents(
            $root . '/stubs/texyla-endpoint.php.stub',
            "<?php require {{AUTOLOAD}};\n",
        );

        return $root;
    }

    /**
     * @return array<array-key, mixed>
     */
    private function languageIndex(): array
    {
        $data = json_decode($this->read('lang/index.json'), true, 8, JSON_THROW_ON_ERROR);
        self::assertIsArray($data);

        return $data;
    }

    public function testFirstPublishCreatesFiles(): void
    {
        $report = $this->publisher()->publish($this->target());

        self::assertFileExists($this->target() . '/texyla.js');
        self::assertFileExists($this->target() . '/texyla.png');
        self::assertFileExists($this->target() . '/assets/icon.svg');
        self::assertFileExists($this->target() . '/toolbar.json');
        self::assertFileExists($this->target() . '/themes/light/theme.css');
        self::assertFileExists($this->target() . '/texyla-endpoint.php');
        self::assertFileExists($this->target() . '/' . Publisher::MANIFEST);
        self::assertContains('texyla.js', $report->created);
        self::assertSame([], $report->updated);
        self::assertSame([], $report->conflicts);
    }

    public function testPublishCreatesLanguageIndexWithBakedLanguages(): void
    {
        $report = $this->publisher()->publish($this->target());

        // Czech and English are baked into the bundle; Slovak ships as the
        // first real language pack, so the index lists all three.
        self::assertContains('lang/index.json', $report->created);
        self::assertContains('lang/sk.json', $report->created);
        self::assertFileExists($this->target() . '/lang/sk.json');
        self::assertSame(
            ['format' => 1, 'languages' => ['cs', 'en', 'sk']],
            $this->languageIndex(),
        );
        self::assertFileDoesNotExist($this->target() . '/lang/.gitkeep');

        $manifest = json_decode($this->read(Publisher::MANIFEST), true, 8, JSON_THROW_ON_ERROR);
        self::assertIsArray($manifest);
        self::assertIsArray($manifest['files']);
        self::assertArrayHasKey('lang/index.json', $manifest['files']);
    }

    public function testPublishCopiesLanguagePacksAndListsThemInIndex(): void
    {
        $library = $this->libraryCopy();
        mkdir($library . '/lang', 0775, true);
        mkdir($library . '/lang/fr.json', 0775, true);

        $german = '{"format":1,"language":"de","strings":{}}' . "\n";
        file_put_contents($library . '/lang/pl.json', '{"format":1,"language":"pl","strings":{}}');
        file_put_contents($library . '/lang/de.json', $german);
        // A pack for a baked language is copied, but not listed twice.
        file_put_contents($library . '/lang/cs.json', '{"format":1,"language":"cs","strings":{}}');
        // Not taken over: the repository index (the published one is
        // generated), invalid codes and other files.
        file_put_contents($library . '/lang/index.json', '{"format":1,"languages":["xx"]}');
        // An uppercase code is invalid, but on a case-insensitive file
        // system (Windows) DE.json is the same file as de.json above, so
        // this case can only be set up where names are case-sensitive.
        $caseSensitive = PHP_OS_FAMILY !== 'Windows';
        if ($caseSensitive) {
            file_put_contents($library . '/lang/DE.json', '{}');
        }
        file_put_contents($library . '/lang/de-DE.json', '{}');
        file_put_contents($library . '/lang/notes.txt', 'poznámky');
        file_put_contents($library . '/lang/.gitkeep', '');

        $report = (new Publisher($library, $this->vendorDir(), 'test'))
            ->publish($this->target());

        self::assertContains('lang/de.json', $report->created);
        self::assertSame($german, $this->read('lang/de.json'));
        self::assertFileExists($this->target() . '/lang/pl.json');
        self::assertFileExists($this->target() . '/lang/cs.json');
        self::assertSame(
            ['format' => 1, 'languages' => ['cs', 'en', 'de', 'pl']],
            $this->languageIndex(),
        );
        if ($caseSensitive) {
            self::assertFileDoesNotExist($this->target() . '/lang/DE.json');
        }
        self::assertFileDoesNotExist($this->target() . '/lang/de-DE.json');
        self::assertFileDoesNotExist($this->target() . '/lang/notes.txt');
        self::assertFileDoesNotExist($this->target() . '/lang/.gitkeep');
        self::assertDirectoryDoesNotExist($this->target() . '/lang/fr.json');
    }

    public function testPublishWithoutLanguageDirectoryCreatesOnlyIndex(): void
    {
        // An older package without a lang/ directory at all.
        $library = $this->libraryCopy();

        (new Publisher($library, $this->vendorDir(), 'test'))
            ->publish($this->target());

        self::assertSame(
            ['format' => 1, 'languages' => ['cs', 'en']],
            $this->languageIndex(),
        );

        $entries = scandir($this->target() . '/lang');
        self::assertIsArray($entries);
        self::assertSame(['index.json'], array_values(array_diff($entries, ['.', '..'])));
    }

    public function testForeignLanguagePackInTargetIsKept(): void
    {
        // A language the user added by hand; it was never in the manifest.
        mkdir($this->target() . '/lang', 0775, true);
        $own = '{"format":1,"language":"de","strings":{"button.bold":"Fett"}}' . "\n";
        file_put_contents($this->target() . '/lang/de.json', $own);

        $report = $this->publisher()->publish($this->target());
        $again = $this->publisher()->publish($this->target());

        self::assertSame($own, $this->read('lang/de.json'));
        self::assertNotContains('lang/de.json', $report->conflicts);
        self::assertNotContains('lang/de.json', $report->removed);
        self::assertNotContains('lang/de.json', $again->removed);
        self::assertFalse($again->hasChanges());

        // The foreign pack does not appear in the generated index; the
        // host application lists it via data-lang-list instead.
        self::assertSame(
            ['format' => 1, 'languages' => ['cs', 'en', 'sk']],
            $this->languageIndex(),
        );
    }

    public function testModifiedLanguageIndexIsKeptAndNewVersionSavedNextToIt(): void
    {
        $this->publisher()->publish($this->target());
        $generated = $this->read('lang/index.json');
        $modified = '{"format":1,"languages":["cs","en","de"]}' . "\n";
        file_put_contents($this->target() . '/lang/index.json', $modified);

        $report = $this->publisher()->publish($this->target());

        self::assertSame(['lang/index.json'], $report->conflicts);
        self::assertSame($modified, $this->read('lang/index.json'));
        self::assertSame($generated, $this->read('lang/index.json.new'));
    }

    public function testCheckOnlyReportsMissingLanguageIndexAndWritesNothing(): void
    {
        $this->publisher()->publish($this->target());
        $manifest = $this->read(Publisher::MANIFEST);
        unlink($this->target() . '/lang/index.json');

        $report = $this->publisher()->publish($this->target(), checkOnly: true);

        self::assertContains('lang/index.json', $report->created);
        self::assertFileDoesNotExist($this->target() . '/lang/index.json');
        self::assertFileDoesNotExist($this->target() . '/lang/index.json.new');
        self::assertSame($manifest, $this->read(Publisher::MANIFEST));
    }

    public function testPublishIncludesAllThemesWithIcons(): void
    {
        $this->publisher()->publish($this->target());

        foreach (['classic', 'light', 'modern'] as $theme) {
            self::assertFileExists(
                $this->target() . '/themes/' . $theme . '/theme.css',
            );
            self::assertFileExists(
                $this->target() . '/themes/' . $theme . '/icons-svg/Text bold.svg',
            );
            self::assertFileExists(
                $this->target() . '/themes/' . $theme . '/icons-svg/Error.svg',
            );
            self::assertFileExists(
                $this->target() . '/themes/' . $theme . '/flags/cs.svg',
            );
            self::assertFileExists(
                $this->target() . '/themes/' . $theme . '/flags/en.svg',
            );
        }

        self::assertDirectoryDoesNotExist($this->target() . '/themes/default');
    }

    public function testPublishedBundleHasNoSourceMapReference(): void
    {
        $this->publisher()->publish($this->target());

        self::assertStringNotContainsString('sourceMappingURL', $this->read('texyla.js'));
    }

    public function testEndpointPointsToAutoloaderAndIsValidPhp(): void
    {
        $this->publisher()->publish($this->target());

        $endpoint = $this->read('texyla-endpoint.php');

        self::assertStringContainsString("require __DIR__ . '/../../vendor/autoload.php';", $endpoint);
        self::assertStringNotContainsString('{{AUTOLOAD}}', $endpoint);

        // Constants predefined by the application must neither be overwritten
        // nor raise a warning.
        self::assertStringContainsString("if (!defined('TEXYLA_MAX_REQUEST_SIZE'))", $endpoint);
        self::assertStringContainsString("if (!defined('TEXYLA_LOG_ERRORS'))", $endpoint);

        // Must not throw a ParseError.
        self::assertNotEmpty(token_get_all($endpoint, TOKEN_PARSE));
    }

    public function testSecondPublishChangesNothing(): void
    {
        $first = $this->publisher()->publish($this->target());
        $manifest = $this->read(Publisher::MANIFEST);

        $second = $this->publisher()->publish($this->target());

        self::assertFalse($second->hasChanges());
        self::assertFalse($second->hasConflicts());
        self::assertSame(count($first->created), count($second->unchanged));
        self::assertSame($manifest, $this->read(Publisher::MANIFEST));
    }

    public function testModifiedFileIsKeptAndNewVersionSavedNextToIt(): void
    {
        $this->publisher()->publish($this->target());
        $generated = $this->read('texyla-endpoint.php');
        file_put_contents($this->target() . '/texyla-endpoint.php', $generated . "// moje úprava\n");

        $report = $this->publisher()->publish($this->target());

        self::assertSame(['texyla-endpoint.php'], $report->conflicts);
        self::assertStringContainsString('moje úprava', $this->read('texyla-endpoint.php'));
        self::assertSame($generated, $this->read('texyla-endpoint.php.new'));
    }

    public function testConflictPersistsUntilResolved(): void
    {
        $this->publisher()->publish($this->target());
        $generated = $this->read('texyla-endpoint.php');
        file_put_contents($this->target() . '/texyla-endpoint.php', "<?php // vlastní\n");

        $this->publisher()->publish($this->target());
        $again = $this->publisher()->publish($this->target());

        self::assertSame(['texyla-endpoint.php'], $again->conflicts);

        // The user resolves the conflict by taking the new version; `.new` disappears.
        file_put_contents($this->target() . '/texyla-endpoint.php', $generated);

        $resolved = $this->publisher()->publish($this->target());

        self::assertSame([], $resolved->conflicts);
        self::assertFileDoesNotExist($this->target() . '/texyla-endpoint.php.new');
    }

    public function testUnmodifiedOutdatedFileIsUpdated(): void
    {
        $this->publisher()->publish($this->target());

        // As if a previous library version had written different content and
        // the user had not changed it.
        $old = "starý obsah\n";
        file_put_contents($this->target() . '/texyla.js', $old);
        $this->setManifestHash('texyla.js', hash('sha256', $old));

        $report = $this->publisher()->publish($this->target());

        self::assertSame(['texyla.js'], $report->updated);
        self::assertSame([], $report->conflicts);
        self::assertStringNotContainsString('starý obsah', $this->read('texyla.js'));
    }

    public function testForeignFileIsNotOverwritten(): void
    {
        mkdir($this->target(), 0775, true);
        file_put_contents($this->target() . '/texyla.js', "cizí soubor\n");

        $report = $this->publisher()->publish($this->target());

        self::assertSame(['texyla.js'], $report->conflicts);
        self::assertSame("cizí soubor\n", $this->read('texyla.js'));
        self::assertFileExists($this->target() . '/texyla.js.new');
    }

    public function testForceOverwritesModifiedFiles(): void
    {
        $this->publisher()->publish($this->target());
        $generated = $this->read('texyla-endpoint.php');
        file_put_contents($this->target() . '/texyla-endpoint.php', "<?php // vlastní\n");
        $this->publisher()->publish($this->target());

        $report = $this->publisher()->publish($this->target(), force: true);

        self::assertSame(['texyla-endpoint.php'], $report->updated);
        self::assertSame($generated, $this->read('texyla-endpoint.php'));
        self::assertFileDoesNotExist($this->target() . '/texyla-endpoint.php.new');
    }

    public function testUnmodifiedFileThatLibraryNoLongerShipsIsRemoved(): void
    {
        $this->publisher()->publish($this->target());

        mkdir($this->target() . '/themes/zaniklé', 0775, true);
        file_put_contents($this->target() . '/themes/zaniklé/theme.css', 'a');
        $this->setManifestHash('themes/zaniklé/theme.css', hash('sha256', 'a'));

        $report = $this->publisher()->publish($this->target());

        self::assertSame(['themes/zaniklé/theme.css'], $report->removed);
        self::assertFileDoesNotExist($this->target() . '/themes/zaniklé/theme.css');
        self::assertDirectoryDoesNotExist($this->target() . '/themes/zaniklé');
        self::assertDirectoryExists($this->target() . '/themes');
    }

    public function testModifiedFileThatLibraryNoLongerShipsIsKept(): void
    {
        $this->publisher()->publish($this->target());

        mkdir($this->target() . '/themes/zaniklé', 0775, true);
        file_put_contents($this->target() . '/themes/zaniklé/theme.css', 'upraveno');
        $this->setManifestHash('themes/zaniklé/theme.css', hash('sha256', 'původní'));

        $report = $this->publisher()->publish($this->target(), force: true);

        self::assertSame(['themes/zaniklé/theme.css'], $report->kept);
        self::assertFileExists($this->target() . '/themes/zaniklé/theme.css');
    }

    public function testCheckOnlyChangesNothing(): void
    {
        $report = $this->publisher()->publish($this->target(), checkOnly: true);

        self::assertTrue($report->hasChanges());
        self::assertDirectoryDoesNotExist($this->target());
    }

    public function testThemeFilterPublishesOnlyChosenThemeAndPrunesOthers(): void
    {
        $this->publisher()->publish($this->target());
        self::assertFileExists($this->target() . '/themes/classic/theme.css');

        $report = $this->publisher()->publish($this->target(), ['light']);

        self::assertFileExists($this->target() . '/themes/light/theme.css');
        self::assertFileDoesNotExist($this->target() . '/themes/classic/theme.css');
        self::assertContains('themes/classic/theme.css', $report->removed);
    }

    public function testUnknownThemeIsRejected(): void
    {
        $this->expectException(\InvalidArgumentException::class);
        $this->expectExceptionMessage('Unknown theme "neexistuje"');

        $this->publisher()->publish($this->target(), ['neexistuje']);
    }

    public function testTargetMustNotContainOrBeInsideVendor(): void
    {
        foreach ([$this->project, $this->vendorDir(), $this->vendorDir() . '/x'] as $target) {
            try {
                $this->publisher()->publish($target);
                self::fail('Cíl ' . $target . ' měl být odmítnut.');
            } catch (\InvalidArgumentException $e) {
                self::assertStringContainsString('must not contain or be inside', $e->getMessage());
            }
        }
    }

    public function testFilesystemRootTargetIsRejected(): void
    {
        // The filesystem root (on Windows the root of the drive on which
        // vendor lies) contains both vendor and the library, so it must not pass.
        $root = DIRECTORY_SEPARATOR === '\\'
            ? substr(Publisher::normalize($this->vendorDir()), 0, 3)
            : '/';

        $this->expectException(\InvalidArgumentException::class);
        $this->expectExceptionMessage('must not contain or be inside');

        $this->publisher()->publish($root);
    }

    public function testFilesOutsideTargetAreUntouched(): void
    {
        file_put_contents($this->project . '/public/index.php', "<?php // aplikace\n");
        file_put_contents($this->project . '/public/other.txt', "jiný\n");

        $this->publisher()->publish($this->target());
        $this->publisher()->publish($this->target(), force: true);

        self::assertSame("<?php // aplikace\n", file_get_contents($this->project . '/public/index.php'));
        self::assertSame("jiný\n", file_get_contents($this->project . '/public/other.txt'));
    }

    public function testCorruptedManifestIsReportedAndTreatedAsEmpty(): void
    {
        $this->publisher()->publish($this->target());
        file_put_contents($this->target() . '/' . Publisher::MANIFEST, '{rozbité');

        $report = $this->publisher()->publish($this->target());

        self::assertNotSame([], $report->warnings);
        // Files identical to the offered ones are not considered a conflict.
        self::assertSame([], $report->conflicts);
        self::assertSame([], $report->created);
    }

    public function testNormalizeResolvesDotSegmentsAndBackslashes(): void
    {
        self::assertSame('/a/c/d', Publisher::normalize('/a/b/../c/./d/'));
        self::assertSame('C:/x/z', Publisher::normalize('C:\\x\\y\\..\\z'));
        self::assertSame('/', Publisher::normalize('/'));
        self::assertSame('C:/', Publisher::normalize('C:\\'));
    }

    public function testNormalizePreservesUncPrefix(): void
    {
        // A UNC path must not silently turn into a local /server/share/…
        self::assertSame(
            '//server/share/project/public',
            Publisher::normalize('\\\\server\\share\\project\\public'),
        );
        self::assertSame(
            '//server/share/project/public',
            Publisher::normalize('//server/share/project/public/'),
        );
        self::assertSame('//server/share', Publisher::normalize('\\\\server\\share\\'));
        // `..` does not climb above the share.
        self::assertSame(
            '//server/share/public',
            Publisher::normalize('\\\\server\\share\\project\\..\\..\\public'),
        );
        self::assertSame(
            '//server/share',
            Publisher::normalize('//server/share/..'),
        );
        // The extended Windows form is converted to a normal path.
        self::assertSame(
            '//server/share/project',
            Publisher::normalize('\\\\?\\UNC\\server\\share\\project'),
        );
        self::assertSame(
            'C:/project',
            Publisher::normalize('\\\\?\\C:\\project'),
        );
    }

    public function testNormalizeRelativePathFromFilesystemRootIsNotUnc(): void
    {
        $cwd = getcwd();
        self::assertNotFalse($cwd);

        try {
            // A drive root, or filesystem root: the relative path
            // must not turn into the UNC form `//public/texyla`.
            self::assertTrue(chdir(DIRECTORY_SEPARATOR));
            $normalized = Publisher::normalize('public/texyla');
            self::assertStringEndsWith('/public/texyla', $normalized);
            self::assertStringStartsNotWith('//', $normalized);
        } finally {
            chdir($cwd);
        }
    }

    public function testRelativePath(): void
    {
        self::assertSame(
            '../../vendor/autoload.php',
            Publisher::relativePath('/p/public/texyla', '/p/vendor/autoload.php'),
        );
        self::assertSame(
            '../vendor/autoload.php',
            Publisher::relativePath('/p/public', '/p/vendor/autoload.php'),
        );
        // Different drives on Windows: no relative path exists.
        self::assertSame(
            'D:/v/autoload.php',
            Publisher::relativePath('C:/a/b', 'D:/v/autoload.php'),
        );
        // The same UNC share: a relative path as with a local one.
        self::assertSame(
            '../../vendor/autoload.php',
            Publisher::relativePath(
                '//server/share/p/public/texyla',
                '//server/share/p/vendor/autoload.php',
            ),
        );
        // A different share, a different server, and UNC against a drive/local path:
        // no relative path exists; the absolute one is returned.
        self::assertSame(
            '//server/other/vendor/autoload.php',
            Publisher::relativePath(
                '//server/share/public/texyla',
                '//server/other/vendor/autoload.php',
            ),
        );
        self::assertSame(
            '//jiny/share/vendor/autoload.php',
            Publisher::relativePath(
                '//server/share/public/texyla',
                '//jiny/share/vendor/autoload.php',
            ),
        );
        self::assertSame(
            'C:/p/vendor/autoload.php',
            Publisher::relativePath(
                '//server/share/public/texyla',
                'C:/p/vendor/autoload.php',
            ),
        );
        self::assertSame(
            '//server/share/vendor/autoload.php',
            Publisher::relativePath(
                '/p/public/texyla',
                '//server/share/vendor/autoload.php',
            ),
        );
    }

    private function setManifestHash(string $relative, string $hash): void
    {
        $path = $this->target() . '/' . Publisher::MANIFEST;
        $manifest = json_decode((string) file_get_contents($path), true, 8, JSON_THROW_ON_ERROR);
        self::assertIsArray($manifest);
        self::assertIsArray($manifest['files']);
        $manifest['files'][$relative] = $hash;

        file_put_contents($path, json_encode($manifest, JSON_THROW_ON_ERROR));
    }

    private function firstToolbarIcon(): string
    {
        $data = json_decode(
            (string) file_get_contents($this->libraryRoot() . '/config/toolbar.json'),
            true,
            16,
            JSON_THROW_ON_ERROR,
        );
        self::assertIsArray($data);
        self::assertIsArray($data['buttons']);

        foreach ($data['buttons'] as $button) {
            if (is_array($button) && is_string($button['icon'] ?? null) && $button['icon'] !== '') {
                return $button['icon'];
            }
        }

        self::fail('toolbar.json neobsahuje žádnou ikonu.');
    }

    private function unusedIcon(): string
    {
        // An icon referenced by neither the toolbar nor the code; it must exist
        // in the library.
        self::assertFileExists($this->libraryRoot() . '/themes/classic/icons-svg/Cup.svg');

        return 'icons-svg/Cup.svg';
    }

    public function testOnlyIconsInUseArePublished(): void
    {
        $report = $this->publisher()->publish($this->target());

        self::assertFileExists($this->target() . '/themes/classic/' . $this->firstToolbarIcon());
        self::assertFileDoesNotExist($this->target() . '/themes/classic/' . $this->unusedIcon());
        self::assertFileDoesNotExist($this->target() . '/themes/classic/icons/bold.png');
        self::assertTrue($report->iconsSkipped > 0);
        self::assertTrue($report->iconsPublished > 0);
    }

    public function testIconsReferencedByCodeAndFlagsAreAlwaysPublished(): void
    {
        $this->publisher()->publish($this->target());

        self::assertFileExists($this->target() . '/themes/classic/icons-svg/Error.svg');

        for ($level = 1; $level <= 6; ++$level) {
            self::assertFileExists($this->target() . '/themes/classic/icons-svg/Text heading ' . $level . '.svg');
        }

        self::assertFileExists($this->target() . '/themes/classic/flags/cs.svg');
        self::assertFileExists($this->target() . '/themes/classic/flags/en.svg');
    }

    public function testAllIconsOptionPublishesEveryIcon(): void
    {
        $report = $this->publisher()->publish($this->target(), allIcons: true);

        self::assertFileExists($this->target() . '/themes/classic/' . $this->unusedIcon());
        self::assertFileExists($this->target() . '/themes/classic/icons/bold.png');
        self::assertSame(0, $report->iconsSkipped);
    }

    public function testExtraIconCanBeRequested(): void
    {
        $this->publisher()->publish($this->target(), extraIcons: ['Cup']);

        self::assertFileExists($this->target() . '/themes/classic/' . $this->unusedIcon());
    }

    public function testUnknownExtraIconIsRejected(): void
    {
        $this->expectException(\InvalidArgumentException::class);
        $this->expectExceptionMessage('Unknown icon "Neexistuje"');

        $this->publisher()->publish($this->target(), extraIcons: ['Neexistuje']);
    }

    public function testIconsFromClientsOwnToolbarArePublished(): void
    {
        $this->publisher()->publish($this->target());

        $path = $this->target() . '/toolbar.json';
        $toolbar = json_decode($this->read('toolbar.json'), true, 16, JSON_THROW_ON_ERROR);
        self::assertIsArray($toolbar);
        self::assertIsArray($toolbar['buttons']);
        self::assertIsArray($toolbar['buttons'][0]);
        $toolbar['buttons'][0]['icon'] = $this->unusedIcon();
        file_put_contents($path, json_encode($toolbar, JSON_THROW_ON_ERROR));

        $report = $this->publisher()->publish($this->target());

        self::assertFileExists($this->target() . '/themes/classic/' . $this->unusedIcon());
        self::assertContains('toolbar.json', $report->conflicts);
    }

    public function testIconNoLongerInUseIsRemovedOnNextPublish(): void
    {
        $this->publisher()->publish($this->target(), allIcons: true);
        self::assertFileExists($this->target() . '/themes/classic/' . $this->unusedIcon());

        $report = $this->publisher()->publish($this->target());

        self::assertContains('themes/classic/' . $this->unusedIcon(), $report->removed);
        self::assertFileDoesNotExist($this->target() . '/themes/classic/' . $this->unusedIcon());
    }

    public function testBrokenClientToolbarFallsBackToLibraryIcons(): void
    {
        $this->publisher()->publish($this->target());
        file_put_contents($this->target() . '/toolbar.json', '{rozbité');

        $report = $this->publisher()->publish($this->target());

        self::assertFileExists($this->target() . '/themes/classic/' . $this->firstToolbarIcon());
        self::assertSame(['toolbar.json'], $report->conflicts);
    }
    public function testPublishRecoversManifestAfterInterruptedWrite(): void
    {
        $this->publisher()->publish($this->target());

        // Interruption after writing a file, before writing the manifest:
        // the manifest record is missing, the file is already new.
        $path = $this->target() . '/' . Publisher::MANIFEST;
        $manifest = json_decode((string) file_get_contents($path), true, 8, JSON_THROW_ON_ERROR);
        self::assertIsArray($manifest);
        self::assertIsArray($manifest['files']);
        unset($manifest['files']['texyla.js']);
        file_put_contents($path, json_encode($manifest, JSON_THROW_ON_ERROR));

        $report = $this->publisher()->publish($this->target());

        self::assertSame([], $report->conflicts);
        $restored = json_decode((string) file_get_contents($path), true, 8, JSON_THROW_ON_ERROR);
        self::assertIsArray($restored);
        self::assertIsArray($restored['files']);
        self::assertArrayHasKey('texyla.js', $restored['files']);
    }

    public function testOldOrphanedTemporaryFileIsCleanedFreshOneKept(): void
    {
        $this->publisher()->publish($this->target());

        $old = $this->target() . '/texyla.js.tmp-0123456789ab';
        $fresh = $this->target() . '/texyla.png.tmp-0123456789ab';
        file_put_contents($old, 'část');
        file_put_contents($fresh, 'část');
        touch($old, time() - 7200);

        $this->publisher()->publish($this->target());

        self::assertFileDoesNotExist($old);
        self::assertFileExists($fresh);
    }

    public function testBackupFromInterruptedPublishIsKeptAndReported(): void
    {
        $this->publisher()->publish($this->target());

        $backup = $this->target() . '/texyla.js.bak-0123456789ab';
        file_put_contents($backup, "původní obsah\n");
        touch($backup, time() - 7200);

        $report = $this->publisher()->publish($this->target());

        self::assertFileExists($backup);
        self::assertNotSame([], $report->warnings);
    }

    public function testConcurrentPublishIsRejectedByLock(): void
    {
        $this->publisher()->publish($this->target());

        $lock = fopen(Publisher::lockPath($this->target()), 'cb');
        self::assertNotFalse($lock);
        self::assertTrue(flock($lock, LOCK_EX | LOCK_NB));

        try {
            $this->publisher()->publish($this->target());
            self::fail('Souběžná publikace měla být odmítnuta zámkem.');
        } catch (\RuntimeException $e) {
            self::assertStringContainsString('already running', $e->getMessage());
        } finally {
            flock($lock, LOCK_UN);
            fclose($lock);
        }

        // After the lock is released, publishing goes through again.
        $report = $this->publisher()->publish($this->target());
        self::assertSame([], $report->conflicts);
    }

    public function testInterruptedDuringWritesRecoversOnNextPublish(): void
    {
        $this->publisher()->publish($this->target());

        // Interruption in the middle of the writes: one file is already new
        // (content identical to the offered one), the second is still old, and
        // the manifest knows nothing about it (records match the old content).
        $old = "starý obsah\n";
        file_put_contents($this->target() . '/texyla.png', $old);
        $this->setManifestHash('texyla.png', hash('sha256', $old));
        $path = $this->target() . '/' . Publisher::MANIFEST;
        $manifest = json_decode((string) file_get_contents($path), true, 8, JSON_THROW_ON_ERROR);
        self::assertIsArray($manifest);
        self::assertIsArray($manifest['files']);
        unset($manifest['files']['texyla.js']);
        file_put_contents($path, json_encode($manifest, JSON_THROW_ON_ERROR));

        $report = $this->publisher()->publish($this->target());

        self::assertSame([], $report->conflicts);
        self::assertSame(['texyla.png'], $report->updated);
        $restored = json_decode((string) file_get_contents($path), true, 8, JSON_THROW_ON_ERROR);
        self::assertIsArray($restored);
        self::assertIsArray($restored['files']);
        self::assertArrayHasKey('texyla.js', $restored['files']);
        self::assertSame(
            hash('sha256', $this->read('texyla.png')),
            $restored['files']['texyla.png'],
        );
    }

    public function testMissingManifestAfterWritesIsRecreated(): void
    {
        $this->publisher()->publish($this->target());

        // Interruption just before writing the manifest.
        unlink($this->target() . '/' . Publisher::MANIFEST);

        $report = $this->publisher()->publish($this->target());

        self::assertSame([], $report->conflicts);
        self::assertFileExists($this->target() . '/' . Publisher::MANIFEST);
    }

    public function testInterruptedRemovalRecoversManifest(): void
    {
        $this->publisher()->publish($this->target());

        // The file is already deleted, the manifest still records it, and the
        // library does not ship it (an extra record).
        $this->setManifestHash('themes/zaniklé/theme.css', hash('sha256', 'a'));

        $report = $this->publisher()->publish($this->target());

        self::assertSame([], $report->conflicts);
        $path = $this->target() . '/' . Publisher::MANIFEST;
        $manifest = json_decode((string) file_get_contents($path), true, 8, JSON_THROW_ON_ERROR);
        self::assertIsArray($manifest);
        self::assertIsArray($manifest['files']);
        self::assertArrayNotHasKey('themes/zaniklé/theme.css', $manifest['files']);
    }

    public function testConflictNewWithoutManifestEvidenceRecovers(): void
    {
        $this->publisher()->publish($this->target());
        file_put_contents($this->target() . '/texyla.js', "uživatel\n");
        $this->publisher()->publish($this->target());
        self::assertFileExists($this->target() . '/texyla.js.new');

        // Interruption after writing .new, before recording it in the manifest.
        $path = $this->target() . '/' . Publisher::MANIFEST;
        $manifest = json_decode((string) file_get_contents($path), true, 8, JSON_THROW_ON_ERROR);
        self::assertIsArray($manifest);
        unset($manifest['conflicts']);
        file_put_contents($path, json_encode($manifest, JSON_THROW_ON_ERROR));

        $report = $this->publisher()->publish($this->target());

        self::assertSame(['texyla.js'], $report->conflicts);
        self::assertSame([], $report->warnings);
        $restored = json_decode((string) file_get_contents($path), true, 8, JSON_THROW_ON_ERROR);
        self::assertIsArray($restored);
        self::assertIsArray($restored['conflicts']);
        self::assertArrayHasKey('texyla.js', $restored['conflicts']);
    }

    public function testFailedBackupRestoreStateRecoversOnNextPublish(): void
    {
        $this->publisher()->publish($this->target());

        // State after a failed backup restore: the target file is missing, the
        // original content is in .bak-*, the new content in .tmp-*.
        unlink($this->target() . '/texyla.js');
        $backup = $this->target() . '/texyla.js.bak-0123456789ab';
        $temporary = $this->target() . '/texyla.js.tmp-0123456789ab';
        file_put_contents($backup, "původní obsah\n");
        file_put_contents($temporary, "nový obsah\n");
        touch($temporary, time() - 7200);

        $report = $this->publisher()->publish($this->target());

        self::assertContains('texyla.js', $report->created);
        self::assertFileExists($this->target() . '/texyla.js');
        // The backup is not deleted, only reported; the old tmp is cleaned up.
        self::assertFileExists($backup);
        self::assertNotSame([], $report->warnings);
        self::assertFileDoesNotExist($temporary);
    }

    public function testOldTemporaryFileInSubdirectoryIsCleaned(): void
    {
        $this->publisher()->publish($this->target());

        $stale = $this->target() . '/themes/classic/theme.css.tmp-0123456789ab';
        file_put_contents($stale, 'část');
        touch($stale, time() - 7200);

        $this->publisher()->publish($this->target());

        self::assertFileDoesNotExist($stale);
    }

    public function testCheckOnlyDoesNotModifyTargetDirectory(): void
    {
        $this->publisher()->publish($this->target());
        $before = $this->snapshot($this->target());

        $report = $this->publisher()->publish($this->target(), checkOnly: true);

        self::assertSame([], $report->conflicts);
        self::assertSame($before, $this->snapshot($this->target()));
        // The lock lies outside the target directory.
        self::assertFalse(str_starts_with(
            Publisher::lockPath($this->target()),
            $this->target() . '/',
        ));
    }

    public function testCheckOnlyCreatesNoDirectories(): void
    {
        // Neither the target nor its parents exist; the check must not create
        // even empty directories.
        $nested = $this->target() . '/a/b';
        $report = $this->publisher()->publish($nested, checkOnly: true);

        self::assertNotSame([], $report->created);
        self::assertDirectoryDoesNotExist($this->target());

        // An existing target with missing subdirectories remains unchanged.
        $this->publisher()->publish($this->target());
        $before = $this->snapshot($this->target());
        $this->publisher()->publish($this->target(), checkOnly: true);
        self::assertSame($before, $this->snapshot($this->target()));
    }

    public function testCheckOnlyWaitsForFirstPublishLock(): void
    {
        // The target does not exist yet and the lock was never in it; the check
        // still synchronizes on the same lock as the first publish.
        self::assertDirectoryDoesNotExist($this->target());

        $lock = fopen(Publisher::lockPath($this->target()), 'cb');
        self::assertNotFalse($lock);
        self::assertTrue(flock($lock, LOCK_EX | LOCK_NB));

        $script = $this->project . '/check.php';
        file_put_contents($script, sprintf(
            "<?php\nrequire %s;\nrequire %s;\n"
            . "(new Texyla\\Publish\\Publisher(%s, %s, 'test'))"
            . "->publish(%s, checkOnly: true);\necho 'done';\n",
            var_export($this->libraryRoot() . '/PHP/Publish/PublishReport.php', true),
            var_export($this->libraryRoot() . '/PHP/Publish/Publisher.php', true),
            var_export($this->libraryRoot(), true),
            var_export($this->vendorDir(), true),
            var_export($this->target(), true),
        ));

        $process = proc_open(
            [PHP_BINARY, $script],
            [1 => ['pipe', 'w'], 2 => ['pipe', 'w']],
            $pipes,
        );
        self::assertIsResource($process);

        try {
            usleep(500_000);
            $status = proc_get_status($process);
            self::assertTrue(
                $status['running'],
                'Kontrola měla čekat na sdílený zámek.',
            );

            flock($lock, LOCK_UN);
            fclose($lock);
            $lock = null;

            $output = stream_get_contents($pipes[1]);
            fclose($pipes[1]);
            fclose($pipes[2]);
            $exitCode = proc_close($process);
            $process = null;

            self::assertSame(0, $exitCode);
            self::assertSame('done', $output);
            // The check created nothing in the target.
            self::assertDirectoryDoesNotExist($this->target());
        } finally {
            if ($lock !== null) {
                flock($lock, LOCK_UN);
                fclose($lock);
            }

            if ($process !== null) {
                proc_terminate($process);
                proc_close($process);
            }
        }
    }

    /** @return array<string, string> relative path => content fingerprint */
    private function snapshot(string $directory): array
    {
        $result = [];
        $iterator = new \RecursiveIteratorIterator(
            new \RecursiveDirectoryIterator($directory, \FilesystemIterator::SKIP_DOTS),
        );

        foreach ($iterator as $file) {
            if ($file instanceof \SplFileInfo && $file->isFile()) {
                $result[substr($file->getPathname(), strlen($directory))] =
                    hash('sha256', (string) file_get_contents($file->getPathname()));
            }
        }

        ksort($result);

        return $result;
    }

    /** Prepares an update of texyla.js (old content recorded in the manifest). */
    private function prepareOutdatedJs(): string
    {
        $this->publisher()->publish($this->target());
        $old = "starý obsah\n";
        file_put_contents($this->target() . '/texyla.js', $old);
        $this->setManifestHash('texyla.js', hash('sha256', $old));

        return $old;
    }

    public function testWriteFailureKeepsOriginalAndCleansTemporary(): void
    {
        $old = $this->prepareOutdatedJs();
        FaultInjection::$fwriteHook = static fn (): bool => false;

        try {
            $this->publisher()->publish($this->target());
            self::fail('Zápis měl selhat.');
        } catch (\RuntimeException $e) {
            self::assertStringContainsString('Cannot write file', $e->getMessage());
        } finally {
            FaultInjection::reset();
        }

        self::assertSame($old, $this->read('texyla.js'));
        self::assertSame([], self::globOrEmpty($this->target() . '/*.tmp-*'));
    }

    public function testRenameFailureRestoresOriginalFromBackup(): void
    {
        $old = $this->prepareOutdatedJs();

        // Renaming the temporary file onto the target fails even after moving
        // the original into a backup; restoring the backup succeeds.
        FaultInjection::$renameHook = static function (string $from, string $to): ?bool {
            return str_contains($from, '.tmp-') && str_ends_with($to, '/texyla.js')
                ? false
                : null;
        };

        try {
            $this->publisher()->publish($this->target());
            self::fail('Publikace měla selhat na přejmenování.');
        } catch (\RuntimeException $e) {
            self::assertStringContainsString('Cannot write file', $e->getMessage());
        } finally {
            FaultInjection::reset();
        }

        self::assertSame($old, $this->read('texyla.js'));
        self::assertSame([], self::globOrEmpty($this->target() . '/*.tmp-*'));
        self::assertSame([], self::globOrEmpty($this->target() . '/*.bak-*'));

        // The next publish completes the update.
        $report = $this->publisher()->publish($this->target());
        self::assertSame(['texyla.js'], $report->updated);
    }

    public function testBackupRestoreFailurePreservesBothVersions(): void
    {
        $old = $this->prepareOutdatedJs();

        // Both renaming the temporary file and restoring the backup fail.
        FaultInjection::$renameHook = static function (string $from, string $to): ?bool {
            return str_ends_with($to, '/texyla.js') ? false : null;
        };

        try {
            $this->publisher()->publish($this->target());
            self::fail('Publikace měla selhat na obnově zálohy.');
        } catch (\RuntimeException $e) {
            self::assertStringContainsString('kept as', $e->getMessage());
        } finally {
            FaultInjection::reset();
        }

        self::assertFileDoesNotExist($this->target() . '/texyla.js');
        $backups = self::globOrEmpty($this->target() . '/*.bak-*');
        $temporaries = self::globOrEmpty($this->target() . '/*.tmp-*');
        self::assertCount(1, $backups);
        self::assertCount(1, $temporaries);
        self::assertSame($old, file_get_contents($backups[0]));
        self::assertStringNotContainsString(
            'starý obsah',
            (string) file_get_contents($temporaries[0]),
        );

        // The next publish creates the file, leaves the backup and reports it.
        touch($temporaries[0], time() - 7200);
        $report = $this->publisher()->publish($this->target());
        self::assertContains('texyla.js', $report->created);
        self::assertFileExists($backups[0]);
        self::assertNotSame([], $report->warnings);
    }

    public function testManifestWriteFailureKeepsOldManifestAndRecovers(): void
    {
        $this->prepareOutdatedJs();
        $manifestBefore = $this->read(Publisher::MANIFEST);

        FaultInjection::$renameHook = static function (string $from, string $to): ?bool {
            return str_contains($from, '.tmp-')
                && str_ends_with($to, '/' . Publisher::MANIFEST)
                ? false
                : null;
        };

        try {
            $this->publisher()->publish($this->target());
            self::fail('Zápis manifestu měl selhat.');
        } catch (\RuntimeException $e) {
            self::assertStringContainsString('Cannot write file', $e->getMessage());
        } finally {
            FaultInjection::reset();
        }

        // The file is already updated; the manifest remained the original.
        self::assertStringNotContainsString('starý obsah', $this->read('texyla.js'));
        self::assertSame($manifestBefore, $this->read(Publisher::MANIFEST));

        // The next publish reconciles the manifest without a conflict.
        $report = $this->publisher()->publish($this->target());
        self::assertSame([], $report->conflicts);
        $manifest = json_decode($this->read(Publisher::MANIFEST), true, 8, JSON_THROW_ON_ERROR);
        self::assertIsArray($manifest);
        self::assertIsArray($manifest['files']);
        self::assertSame(
            hash('sha256', $this->read('texyla.js')),
            $manifest['files']['texyla.js'],
        );
    }

    /** @return list<string> */
    private static function globOrEmpty(string $pattern): array
    {
        $result = glob($pattern);

        return $result === false ? [] : $result;
    }

    private function symlink(string $target, string $link): void
    {
        if (!@symlink($target, $link)) {
            self::markTestSkipped('Symlink nelze vytvořit (oprávnění).');
        }
    }

    public function testTargetSymlinkIntoVendorIsRejected(): void
    {
        $this->symlink($this->vendorDir(), $this->project . '/public/link');

        $this->expectException(\InvalidArgumentException::class);
        $this->expectExceptionMessage('must not contain or be inside');

        $this->publisher()->publish($this->project . '/public/link/texyla');
    }

    public function testSymlinkedDirectoryInsideTargetStopsPublish(): void
    {
        $outside = $this->project . '/outside';
        mkdir($outside, 0775, true);
        mkdir($this->target(), 0775, true);
        $this->symlink($outside, $this->target() . '/themes');

        try {
            $this->publisher()->publish($this->target());
            self::fail('Publikace přes symlink měla být odmítnuta.');
        } catch (\RuntimeException $e) {
            self::assertStringContainsString('symlink', $e->getMessage());
        }

        $entries = scandir($outside);
        self::assertNotFalse($entries);
        self::assertSame([], array_diff($entries, ['.', '..']));
    }

    public function testSymlinkedFileInsideTargetStopsPublish(): void
    {
        $outside = $this->project . '/outside.js';
        file_put_contents($outside, "cizí obsah\n");
        mkdir($this->target(), 0775, true);
        $this->symlink($outside, $this->target() . '/texyla.js');

        try {
            $this->publisher()->publish($this->target());
            self::fail('Publikace přes symlink měla být odmítnuta.');
        } catch (\RuntimeException $e) {
            self::assertStringContainsString('symlink', $e->getMessage());
        }

        self::assertSame("cizí obsah\n", file_get_contents($outside));
    }

    public function testForeignNewFileIsNotDeleted(): void
    {
        $this->publisher()->publish($this->target());
        file_put_contents($this->target() . '/texyla.js.new', "cizí .new\n");

        $report = $this->publisher()->publish($this->target());

        self::assertSame("cizí .new\n", $this->read('texyla.js.new'));
        self::assertNotSame([], $report->warnings);
    }

    public function testForeignNewFileIsNotOverwrittenOnConflict(): void
    {
        $this->publisher()->publish($this->target());
        file_put_contents($this->target() . '/texyla-endpoint.php', "<?php // vlastní\n");
        file_put_contents($this->target() . '/texyla-endpoint.php.new', "cizí .new\n");

        $report = $this->publisher()->publish($this->target());

        self::assertSame(['texyla-endpoint.php'], $report->conflicts);
        self::assertSame("cizí .new\n", $this->read('texyla-endpoint.php.new'));
        self::assertNotSame([], $report->warnings);
    }

    public function testManifestKeysWithDotOrEmptySegmentsDoNotDeletePublishedFiles(): void
    {
        $this->publisher()->publish($this->target());

        // A planted manifest: non-canonical keys with fingerprints of the
        // just-published files. If they passed, './texyla.js' would not be
        // recognized as a requested file and would be deleted as vanished.
        $path = $this->target() . '/' . Publisher::MANIFEST;
        $manifest = json_decode((string) file_get_contents($path), true, 8, JSON_THROW_ON_ERROR);
        self::assertIsArray($manifest);
        self::assertIsArray($manifest['files']);
        $manifest['files']['./texyla.js'] = hash('sha256', $this->read('texyla.js'));
        $manifest['files']['themes//light/theme.css'] = hash('sha256', $this->read('themes/light/theme.css'));
        $manifest['files']['themes/./classic/theme.css'] = hash('sha256', $this->read('themes/classic/theme.css'));
        $manifest['files']['toolbar.json/'] = hash('sha256', $this->read('toolbar.json'));
        $manifest['conflicts'] = ['./texyla.js' => hash('sha256', $this->read('texyla.js'))];
        file_put_contents($path, json_encode($manifest, JSON_THROW_ON_ERROR));

        $report = $this->publisher()->publish($this->target());

        self::assertSame([], $report->removed);
        self::assertSame([], $report->conflicts);
        self::assertFileExists($this->target() . '/texyla.js');
        self::assertFileExists($this->target() . '/themes/light/theme.css');
        self::assertFileExists($this->target() . '/themes/classic/theme.css');
        self::assertFileExists($this->target() . '/toolbar.json');

        // Non-canonical keys are discarded as invalid and do not return to the
        // manifest; the canonical records remain.
        $restored = $this->manifestData();
        self::assertIsArray($restored['files']);
        self::assertArrayHasKey('texyla.js', $restored['files']);
        self::assertArrayNotHasKey('./texyla.js', $restored['files']);
        self::assertArrayNotHasKey('themes//light/theme.css', $restored['files']);
        self::assertArrayNotHasKey('themes/./classic/theme.css', $restored['files']);
        self::assertArrayNotHasKey('toolbar.json/', $restored['files']);
        self::assertArrayNotHasKey('conflicts', $restored);
    }

    public function testDirectoryWhereFileBelongsStopsPublishBeforeWriting(): void
    {
        mkdir($this->target() . '/texyla.js', 0775, true);

        foreach ([true, false] as $checkOnly) {
            try {
                $this->publisher()->publish($this->target(), checkOnly: $checkOnly);
                self::fail('Adresář na místě texyla.js měl publikaci zastavit.');
            } catch (\RuntimeException $e) {
                self::assertStringContainsString('not a regular file', $e->getMessage());
            }
        }

        // Nothing was written: only that directory is in the target.
        $entries = scandir($this->target());
        self::assertNotFalse($entries);
        self::assertSame(['texyla.js'], array_values(array_diff($entries, ['.', '..'])));
    }

    public function testDirectoryWhereManifestBelongsStopsPublishBeforeWriting(): void
    {
        $this->publisher()->publish($this->target());
        file_put_contents($this->target() . '/texyla-endpoint.php', "<?php // vlastní\n");
        unlink($this->target() . '/' . Publisher::MANIFEST);
        mkdir($this->target() . '/' . Publisher::MANIFEST);

        foreach ([true, false] as $checkOnly) {
            try {
                $this->publisher()->publish($this->target(), checkOnly: $checkOnly);
                self::fail('Adresář na místě manifestu měl publikaci zastavit.');
            } catch (\RuntimeException $e) {
                self::assertStringContainsString('not a regular file', $e->getMessage());
            }
        }

        // The conflict did not get written as .new in time; no partial state.
        self::assertFileDoesNotExist($this->target() . '/texyla-endpoint.php.new');
        self::assertSame("<?php // vlastní\n", $this->read('texyla-endpoint.php'));
    }

    public function testDirectoryWhereNewFileBelongsStopsPublishBeforeWriting(): void
    {
        $this->publisher()->publish($this->target());
        file_put_contents($this->target() . '/texyla-endpoint.php', "<?php // vlastní\n");
        mkdir($this->target() . '/texyla-endpoint.php.new');
        $manifestBefore = $this->read(Publisher::MANIFEST);

        foreach ([true, false] as $checkOnly) {
            try {
                $this->publisher()->publish($this->target(), checkOnly: $checkOnly);
                self::fail('Adresář na místě .new měl publikaci zastavit.');
            } catch (\RuntimeException $e) {
                self::assertStringContainsString('not a regular file', $e->getMessage());
            }
        }

        self::assertDirectoryExists($this->target() . '/texyla-endpoint.php.new');
        self::assertSame($manifestBefore, $this->read(Publisher::MANIFEST));
    }

    public function testTargetThatIsFileIsRejected(): void
    {
        file_put_contents($this->target(), "soubor, ne adresář\n");

        foreach ([true, false] as $checkOnly) {
            try {
                $this->publisher()->publish($this->target(), checkOnly: $checkOnly);
                self::fail('Cíl jako soubor měl být odmítnut.');
            } catch (\RuntimeException $e) {
                self::assertStringContainsString('not a directory', $e->getMessage());
            }
        }

        self::assertSame("soubor, ne adresář\n", file_get_contents($this->target()));

        // The same for a target under a file.
        try {
            $this->publisher()->publish($this->target() . '/texyla', checkOnly: true);
            self::fail('Cíl pod souborem měl být odmítnut.');
        } catch (\RuntimeException $e) {
            self::assertStringContainsString('not a directory', $e->getMessage());
        }
    }

    public function testFileWhereDirectoryBelongsStopsPublishBeforeWriting(): void
    {
        mkdir($this->target(), 0775, true);
        file_put_contents($this->target() . '/themes', "soubor, ne adresář\n");

        foreach ([true, false] as $checkOnly) {
            try {
                $this->publisher()->publish($this->target(), checkOnly: $checkOnly);
                self::fail('Soubor na místě adresáře themes měl publikaci zastavit.');
            } catch (\RuntimeException $e) {
                self::assertStringContainsString('not a directory', $e->getMessage());
            }
        }

        // Not even files outside themes were written.
        self::assertFileDoesNotExist($this->target() . '/texyla.js');
        self::assertFileDoesNotExist($this->target() . '/' . Publisher::MANIFEST);
    }

    public function testDirectoryReplacingObsoleteFileIsKeptAndRecorded(): void
    {
        $this->publisher()->publish($this->target());
        mkdir($this->target() . '/themes/zaniklé/theme.css', 0775, true);
        $this->setManifestHash('themes/zaniklé/theme.css', hash('sha256', 'a'));

        $check = $this->publisher()->publish($this->target(), checkOnly: true);
        self::assertSame(['themes/zaniklé/theme.css'], $check->kept);
        self::assertSame([], $check->removed);

        $report = $this->publisher()->publish($this->target());

        self::assertSame(['themes/zaniklé/theme.css'], $report->kept);
        self::assertSame([], $report->removed);
        self::assertDirectoryExists($this->target() . '/themes/zaniklé/theme.css');
        $manifest = $this->manifestData();
        self::assertIsArray($manifest['files']);
        self::assertArrayHasKey('themes/zaniklé/theme.css', $manifest['files']);
    }

    public function testFailedRemovalThrowsAndKeepsManifestRecord(): void
    {
        $this->publisher()->publish($this->target());
        mkdir($this->target() . '/themes/zaniklé', 0775, true);
        file_put_contents($this->target() . '/themes/zaniklé/theme.css', 'a');
        $this->setManifestHash('themes/zaniklé/theme.css', hash('sha256', 'a'));

        FaultInjection::$unlinkHook = static fn (string $path): ?bool => str_ends_with(
            $path,
            '/themes/zaniklé/theme.css',
        ) ? false : null;

        try {
            $this->publisher()->publish($this->target());
            self::fail('Selhání mazání mělo publikaci zastavit výjimkou.');
        } catch (\RuntimeException $e) {
            self::assertStringContainsString('Cannot delete file', $e->getMessage());
        } finally {
            FaultInjection::reset();
        }

        // Both the file and the manifest record remained, so deletion is retried.
        self::assertFileExists($this->target() . '/themes/zaniklé/theme.css');
        $manifest = $this->manifestData();
        self::assertIsArray($manifest['files']);
        self::assertArrayHasKey('themes/zaniklé/theme.css', $manifest['files']);

        $report = $this->publisher()->publish($this->target());

        self::assertSame(['themes/zaniklé/theme.css'], $report->removed);
        self::assertFileDoesNotExist($this->target() . '/themes/zaniklé/theme.css');
        $manifest = $this->manifestData();
        self::assertIsArray($manifest['files']);
        self::assertArrayNotHasKey('themes/zaniklé/theme.css', $manifest['files']);
    }

    public function testFailedStaleNewDeletionThrowsAndRetries(): void
    {
        $this->publisher()->publish($this->target());
        $generated = $this->read('texyla.js');
        file_put_contents($this->target() . '/texyla.js', "uživatel\n");
        $this->publisher()->publish($this->target());
        self::assertFileExists($this->target() . '/texyla.js.new');

        // Conflict resolved by taking the new version; .new is to disappear.
        file_put_contents($this->target() . '/texyla.js', $generated);

        FaultInjection::$unlinkHook = static fn (string $path): ?bool => str_ends_with(
            $path,
            '/texyla.js.new',
        ) ? false : null;

        try {
            $this->publisher()->publish($this->target());
            self::fail('Selhání mazání .new mělo publikaci zastavit výjimkou.');
        } catch (\RuntimeException $e) {
            self::assertStringContainsString('Cannot delete file', $e->getMessage());
        } finally {
            FaultInjection::reset();
        }

        // Both .new and the conflict record in the manifest remained for a retry.
        self::assertFileExists($this->target() . '/texyla.js.new');
        $manifest = $this->manifestData();
        self::assertIsArray($manifest['conflicts']);
        self::assertArrayHasKey('texyla.js', $manifest['conflicts']);

        $report = $this->publisher()->publish($this->target());

        self::assertSame([], $report->conflicts);
        self::assertFileDoesNotExist($this->target() . '/texyla.js.new');
    }

    /** @return array<mixed> */
    private function manifestData(): array
    {
        $data = json_decode($this->read(Publisher::MANIFEST), true, 8, JSON_THROW_ON_ERROR);
        self::assertIsArray($data);

        return $data;
    }

    public function testPublishLeavesNoTemporaryFiles(): void
    {
        $this->publisher()->publish($this->target());
        $this->publisher()->publish($this->target(), force: true);

        $temporary = [];

        $iterator = new \RecursiveIteratorIterator(
            new \RecursiveDirectoryIterator($this->target(), \FilesystemIterator::SKIP_DOTS),
        );

        foreach ($iterator as $file) {
            if ($file instanceof \SplFileInfo && str_contains($file->getFilename(), '.tmp-')) {
                $temporary[] = $file->getPathname();
            }
        }

        self::assertSame([], $temporary);
    }

}
