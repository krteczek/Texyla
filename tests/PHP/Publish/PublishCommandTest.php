<?php

declare(strict_types=1);

namespace Texyla\Tests\Publish;

use Texyla\Publish\PublishCommand;

final class PublishCommandTest extends PublishTestCase
{
    /** @var list<string> */
    private array $output = [];

    private function command(): PublishCommand
    {
        $this->output = [];

        return new PublishCommand(
            $this->libraryRoot(),
            $this->vendorDir(),
            'test',
            function (string $line): void {
                $this->output[] = $line;
            },
        );
    }

    /**
     * @param list<string> $arguments
     */
    private function runCommand(array $arguments): int
    {
        return $this->command()->run(['texyla', ...$arguments]);
    }

    private function text(): string
    {
        return implode("\n", $this->output);
    }

    public function testWithoutArgumentsPrintsUsageAndFails(): void
    {
        self::assertSame(2, $this->runCommand([]));
        self::assertStringContainsString('Usage:', $this->text());
    }

    public function testHelpSucceeds(): void
    {
        self::assertSame(0, $this->runCommand(['--help']));
        self::assertStringContainsString('texyla publish', $this->text());
    }

    public function testUnknownCommandAndOptionFail(): void
    {
        self::assertSame(2, $this->runCommand(['build']));
        self::assertStringContainsString('Unknown command "build"', $this->text());

        self::assertSame(2, $this->runCommand(['publish', '--nope']));
        self::assertStringContainsString('Unknown option "--nope"', $this->text());

        self::assertSame(2, $this->runCommand(['publish', '--target=']));
        self::assertStringContainsString('needs a value', $this->text());
    }

    public function testPublishUsesPublicTextylaByDefault(): void
    {
        self::assertSame(0, $this->runCommand(['publish']));

        self::assertFileExists($this->project . '/public/texyla/texyla.js');
        self::assertStringContainsString('Done:', $this->text());
    }

    public function testPublishWithoutPublicDirectoryAsksForTarget(): void
    {
        rmdir($this->project . '/public');

        self::assertSame(2, $this->runCommand(['publish']));
        self::assertStringContainsString('Use --target=DIR', $this->text());
    }

    public function testTargetAndThemeOptionsAcceptSeparateValues(): void
    {
        $target = $this->project . '/public/jinam';

        self::assertSame(0, $this->runCommand(['publish', '--target', $target, '--theme', 'light']));

        self::assertFileExists($target . '/themes/light/theme.css');
        self::assertFileDoesNotExist($target . '/themes/classic/theme.css');
    }

    public function testCheckReportsOutOfDateFilesWithoutWriting(): void
    {
        self::assertSame(1, $this->runCommand(['publish', '--check']));
        self::assertDirectoryDoesNotExist($this->project . '/public/texyla');

        self::assertSame(0, $this->runCommand(['publish']));
        self::assertSame(0, $this->runCommand(['publish', '--check']));
    }

    public function testCheckFailsOnLocalModification(): void
    {
        $this->runCommand(['publish']);
        file_put_contents($this->project . '/public/texyla/texyla-endpoint.php', "<?php // vlastní\n");

        self::assertSame(1, $this->runCommand(['publish', '--check']));
        self::assertStringContainsString('modified by you', $this->text());
    }

    public function testPublishWithConflictSucceedsButWarns(): void
    {
        $this->runCommand(['publish']);
        file_put_contents($this->project . '/public/texyla/texyla-endpoint.php', "<?php // vlastní\n");

        self::assertSame(0, $this->runCommand(['publish']));
        self::assertStringContainsString('texyla-endpoint.php.new', $this->text());
        self::assertStringContainsString('--force', $this->text());
    }

    public function testUnknownThemeFails(): void
    {
        self::assertSame(2, $this->runCommand(['publish', '--theme=neexistuje']));
        self::assertStringContainsString('Unknown theme', $this->text());
    }

    public function testLongFileListIsAbbreviated(): void
    {
        $this->runCommand(['publish']);

        self::assertStringContainsString('… and ', $this->text());
    }

    public function testIconOptionsAreAccepted(): void
    {
        self::assertSame(0, $this->runCommand(['publish', '--icon=Cup']));
        self::assertFileExists($this->project . '/public/texyla/themes/classic/icons-svg/Cup.svg');
        self::assertStringContainsString('Icons:', $this->text());

        self::assertSame(0, $this->runCommand(['publish', '--all-icons']));
        self::assertStringNotContainsString('Icons:', $this->text());
    }

    public function testCheckAndPublishFailWithDirectoryWhereFileBelongs(): void
    {
        // A directory in place of texyla.js: --check must not report "would
        // create" (exit 1), but an error (exit 2), just like publishing.
        mkdir($this->project . '/public/texyla/texyla.js', 0775, true);

        self::assertSame(2, $this->runCommand(['publish', '--check']));
        self::assertStringContainsString('Error:', $this->text());
        self::assertStringContainsString('not a regular file', $this->text());

        self::assertSame(2, $this->runCommand(['publish']));
        self::assertStringContainsString('not a regular file', $this->text());
        self::assertFileDoesNotExist($this->project . '/public/texyla/texyla-endpoint.php');
    }

    public function testUnknownIconFails(): void
    {
        self::assertSame(2, $this->runCommand(['publish', '--icon=Neexistuje']));
        self::assertStringContainsString('Unknown icon', $this->text());
    }
}
