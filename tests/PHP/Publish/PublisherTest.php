<?php

declare(strict_types=1);

/**
 * Přepisy funkcí v namespace Publisheru pro injekci skutečných selhání
 * (zápis, přejmenování, obnova zálohy, mazání). Bez nastaveného hooku
 * delegují na skutečné funkce. Mazání se simuluje hookem, protože
 * read-only adresář běh pod rootem nezastaví.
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

/** Hooky pro injekci selhání do Publisheru; null = skutečné chování. */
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

    public function testFirstPublishCreatesFiles(): void
    {
        $report = $this->publisher()->publish($this->target());

        self::assertFileExists($this->target() . '/texyla.js');
        self::assertFileExists($this->target() . '/texyla.png');
        self::assertFileExists($this->target() . '/toolbar.json');
        self::assertFileExists($this->target() . '/themes/light/theme.css');
        self::assertFileExists($this->target() . '/texyla-endpoint.php');
        self::assertFileExists($this->target() . '/' . Publisher::MANIFEST);
        self::assertContains('texyla.js', $report->created);
        self::assertSame([], $report->updated);
        self::assertSame([], $report->conflicts);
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

        // Předdefinované konstanty z aplikace se nesmí přepsat ani vyvolat warning.
        self::assertStringContainsString("if (!defined('TEXYLA_MAX_REQUEST_SIZE'))", $endpoint);
        self::assertStringContainsString("if (!defined('TEXYLA_LOG_ERRORS'))", $endpoint);

        // Nesmí vyhodit ParseError.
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

        // Uživatel konflikt vyřeší převzetím nové verze; `.new` zmizí.
        file_put_contents($this->target() . '/texyla-endpoint.php', $generated);

        $resolved = $this->publisher()->publish($this->target());

        self::assertSame([], $resolved->conflicts);
        self::assertFileDoesNotExist($this->target() . '/texyla-endpoint.php.new');
    }

    public function testUnmodifiedOutdatedFileIsUpdated(): void
    {
        $this->publisher()->publish($this->target());

        // Jako by minulá verze knihovny zapsala jiný obsah a uživatel ho nezměnil.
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
        // Kořen souborového systému (na Windows kořen disku, na kterém
        // leží vendor) obsahuje vendor i knihovnu, takže nesmí projít.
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
        // Soubory shodné s nabízenými se nepovažují za konflikt.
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
        // UNC cesta se nesmí tiše změnit na lokální /server/share/…
        self::assertSame(
            '//server/share/project/public',
            Publisher::normalize('\\\\server\\share\\project\\public'),
        );
        self::assertSame(
            '//server/share/project/public',
            Publisher::normalize('//server/share/project/public/'),
        );
        self::assertSame('//server/share', Publisher::normalize('\\\\server\\share\\'));
        // `..` nevystoupá nad sdílení.
        self::assertSame(
            '//server/share/public',
            Publisher::normalize('\\\\server\\share\\project\\..\\..\\public'),
        );
        self::assertSame(
            '//server/share',
            Publisher::normalize('//server/share/..'),
        );
        // Rozšířený tvar Windows se převede na běžnou cestu.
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
            // Kořen disku, resp. souborového systému: relativní cesta
            // se nesmí změnit na UNC tvar `//public/texyla`.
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
        // Různé disky na Windows: relativní cesta neexistuje.
        self::assertSame(
            'D:/v/autoload.php',
            Publisher::relativePath('C:/a/b', 'D:/v/autoload.php'),
        );
        // Stejné UNC sdílení: relativní cesta jako u lokální.
        self::assertSame(
            '../../vendor/autoload.php',
            Publisher::relativePath(
                '//server/share/p/public/texyla',
                '//server/share/p/vendor/autoload.php',
            ),
        );
        // Jiné sdílení, jiný server i UNC proti disku/lokální cestě:
        // relativní cesta neexistuje, vrací se absolutní.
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
        // Ikona, na kterou neodkazuje toolbar ani kód; musí v knihovně existovat.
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

        // Přerušení po zápisu souboru, před zápisem manifestu:
        // záznam v manifestu chybí, soubor už je nový.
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

        // Po uvolnění zámku publikace zase projde.
        $report = $this->publisher()->publish($this->target());
        self::assertSame([], $report->conflicts);
    }

    public function testInterruptedDuringWritesRecoversOnNextPublish(): void
    {
        $this->publisher()->publish($this->target());

        // Přerušení uprostřed zápisů: jeden soubor už je nový (obsah
        // shodný s nabízeným), druhý je pořád starý a manifest o tom
        // nic neví (záznamy odpovídají starému obsahu).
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

        // Přerušení těsně před zápisem manifestu.
        unlink($this->target() . '/' . Publisher::MANIFEST);

        $report = $this->publisher()->publish($this->target());

        self::assertSame([], $report->conflicts);
        self::assertFileExists($this->target() . '/' . Publisher::MANIFEST);
    }

    public function testInterruptedRemovalRecoversManifest(): void
    {
        $this->publisher()->publish($this->target());

        // Soubor už je smazaný, manifest ho pořád eviduje a knihovna
        // ho nedodává (záznam navíc).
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

        // Přerušení po zápisu .new, před evidencí v manifestu.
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

        // Stav po selhání návratu zálohy: cílový soubor chybí, původní
        // obsah je v .bak-*, nový v .tmp-*.
        unlink($this->target() . '/texyla.js');
        $backup = $this->target() . '/texyla.js.bak-0123456789ab';
        $temporary = $this->target() . '/texyla.js.tmp-0123456789ab';
        file_put_contents($backup, "původní obsah\n");
        file_put_contents($temporary, "nový obsah\n");
        touch($temporary, time() - 7200);

        $report = $this->publisher()->publish($this->target());

        self::assertContains('texyla.js', $report->created);
        self::assertFileExists($this->target() . '/texyla.js');
        // Záloha se nemaže, jen se ohlásí; starý tmp se uklidí.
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
        // Zámek leží mimo cílový adresář.
        self::assertFalse(str_starts_with(
            Publisher::lockPath($this->target()),
            $this->target() . '/',
        ));
    }

    public function testCheckOnlyCreatesNoDirectories(): void
    {
        // Cíl ani jeho rodiče neexistují; kontrola nesmí vytvořit
        // ani prázdné adresáře.
        $nested = $this->target() . '/a/b';
        $report = $this->publisher()->publish($nested, checkOnly: true);

        self::assertNotSame([], $report->created);
        self::assertDirectoryDoesNotExist($this->target());

        // Existující cíl s chybějícími podadresáři zůstane beze změny.
        $this->publisher()->publish($this->target());
        $before = $this->snapshot($this->target());
        $this->publisher()->publish($this->target(), checkOnly: true);
        self::assertSame($before, $this->snapshot($this->target()));
    }

    public function testCheckOnlyWaitsForFirstPublishLock(): void
    {
        // Cíl ještě neexistuje a zámek v něm nikdy nebyl; kontrola se
        // přesto synchronizuje na stejném zámku jako první publikace.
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
            // Kontrola v cíli nic nevytvořila.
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

    /** @return array<string, string> relativní cesta => otisk obsahu */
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

    /** Připraví aktualizaci texyla.js (starý obsah evidovaný v manifestu). */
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

        // Přejmenování dočasného souboru na cíl selže i po přesunu
        // původního do zálohy; návrat zálohy projde.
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

        // Další publikace aktualizaci dokončí.
        $report = $this->publisher()->publish($this->target());
        self::assertSame(['texyla.js'], $report->updated);
    }

    public function testBackupRestoreFailurePreservesBothVersions(): void
    {
        $old = $this->prepareOutdatedJs();

        // Selže přejmenování dočasného souboru i návrat zálohy.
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

        // Další publikace soubor vytvoří, zálohu nechá a ohlásí.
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

        // Soubor už je aktualizovaný, manifest zůstal původní.
        self::assertStringNotContainsString('starý obsah', $this->read('texyla.js'));
        self::assertSame($manifestBefore, $this->read(Publisher::MANIFEST));

        // Další publikace manifest srovná bez konfliktu.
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

        // Podstrčený manifest: nekanonické klíče s otisky právě
        // publikovaných souborů. Kdyby prošly, './texyla.js' by se
        // nepoznal jako žádaný soubor a smazal by se jako zaniklý.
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

        // Nekanonické klíče se jako neplatné zahodí a do manifestu
        // se nevrátí; kanonické záznamy zůstanou.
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

        // Nic se nezapsalo: v cíli je jen ten adresář.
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

        // Konflikt se nestihl zapsat jako .new; žádný částečný stav.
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

        // Totéž pro cíl pod souborem.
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

        // Ani soubory mimo themes se nezapsaly.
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

        // Soubor i záznam v manifestu zůstaly, takže se mazání zopakuje.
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

        // Konflikt vyřešen převzetím nové verze; .new má zmizet.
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

        // .new i evidence konfliktu v manifestu zůstaly pro opakování.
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
