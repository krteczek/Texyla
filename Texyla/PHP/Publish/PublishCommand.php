<?php

declare(strict_types=1);

namespace Texyla\Publish;

/**
 * The `vendor/bin/texyla` command line. Supports the `publish` command.
 */
final class PublishCommand
{
    private const USAGE = <<<'TXT'
        Usage:
          texyla publish [--target=DIR] [--theme=NAME]... [--all-icons] [--icon=NAME]...
                         [--force] [--check]

        Copies the public files of Texyla (JavaScript, themes, icons) and the AJAX
        endpoint (texyla-endpoint.php) into the target directory.

        Options:
          --target=DIR   target directory (default: public/texyla next to vendor/)
          --theme=NAME   publish only this theme; repeat for more (default: all)
          --all-icons    publish every icon (default: only the icons in use)
          --icon=NAME    also publish this icon, e.g. --icon=Cup; repeat for more
          --force        overwrite files you have modified
          --check        change nothing; exit code 1 if the files are out of date
          --help         show this help

        A file is overwritten only when it is missing, identical, or unchanged since
        the last publish. Otherwise it is left as it is and the new version is saved
        next to it as FILE.new.
        TXT;

    /** Most files listed in one group (the rest are only counted). */
    private const LIST_LIMIT = 8;

    /** @var callable(string): void */
    private $write;

    /**
     * @param string $libraryRoot the `Texyla/` directory inside the package
     * @param string $vendorDir the application's `vendor/` directory
     * @param (callable(string): void)|null $write output (default STDOUT)
     */
    public function __construct(
        private readonly string $libraryRoot,
        private readonly string $vendorDir,
        private readonly string $libraryVersion = 'unknown',
        ?callable $write = null,
    ) {
        $this->write = $write ?? static function (string $line): void {
            fwrite(STDOUT, $line . "\n");
        };
    }

    /**
     * @param list<string> $argv arguments including the script name
     *
     * @return int 0 = OK, 1 = `--check` found differences, 2 = incorrect
     *     usage or an error
     */
    public function run(array $argv): int
    {
        $args = array_slice($argv, 1);

        if ($args === [] || in_array('--help', $args, true) || in_array('-h', $args, true)) {
            $this->line(self::USAGE);

            return $args === [] ? 2 : 0;
        }

        $command = array_shift($args);

        if ($command !== 'publish') {
            $this->line(sprintf('Unknown command "%s".', $command));
            $this->line(self::USAGE);

            return 2;
        }

        $options = $this->parseOptions($args);

        if (is_string($options)) {
            $this->line($options);
            $this->line(self::USAGE);

            return 2;
        }

        $project = dirname(Publisher::normalize($this->vendorDir));
        $target = $options['target'] ?? $project . '/public/texyla';

        if ($options['target'] === null && !is_dir($project . '/public')) {
            $this->line(sprintf('Directory "%s/public" does not exist. Use --target=DIR.', $project));

            return 2;
        }

        try {
            $report = (new Publisher($this->libraryRoot, $this->vendorDir, $this->libraryVersion))->publish(
                $target,
                $options['themes'],
                $options['force'],
                $options['check'],
                $options['allIcons'],
                $options['icons'],
            );
        } catch (\InvalidArgumentException | \RuntimeException $e) {
            $this->line('Error: ' . $e->getMessage());

            return 2;
        }

        $this->printReport($report, Publisher::normalize($target), $options['check']);

        if ($options['check']) {
            return $report->hasChanges() || $report->hasConflicts() ? 1 : 0;
        }

        return 0;
    }

    /**
     * @param list<string> $args
     *
     * @return array{target: ?string, themes: list<string>, icons: list<string>, force: bool, check: bool, allIcons: bool}|string error text
     */
    private function parseOptions(array $args): array|string
    {
        $options = [
            'target' => null,
            'themes' => [],
            'icons' => [],
            'force' => false,
            'check' => false,
            'allIcons' => false,
        ];
        $count = count($args);

        for ($i = 0; $i < $count; ++$i) {
            $arg = $args[$i];

            if ($arg === '--force') {
                $options['force'] = true;

                continue;
            }

            if ($arg === '--check') {
                $options['check'] = true;

                continue;
            }

            if ($arg === '--all-icons') {
                $options['allIcons'] = true;

                continue;
            }

            if (preg_match('/^--(target|theme|icon)(?:=(.*))?$/s', $arg, $match) !== 1) {
                return sprintf('Unknown option "%s".', $arg);
            }

            $value = $match[2] ?? null;

            if ($value === null) {
                $value = $args[++$i] ?? '';
            }

            if ($value === '') {
                return sprintf('Option --%s needs a value.', $match[1]);
            }

            if ($match[1] === 'target') {
                $options['target'] = $value;
            } elseif ($match[1] === 'icon') {
                $options['icons'][] = $value;
            } else {
                $options['themes'][] = $value;
            }
        }

        return $options;
    }

    private function printReport(PublishReport $report, string $target, bool $check): void
    {
        $this->line(sprintf('Texyla %s: %s', $check ? 'check' : 'publish', $target));

        $verbs = $check
            ? ['created' => 'would create', 'updated' => 'would update', 'removed' => 'would remove']
            : ['created' => 'created', 'updated' => 'updated', 'removed' => 'removed'];

        $this->listFiles('+', $verbs['created'], $report->created);
        $this->listFiles('~', $verbs['updated'], $report->updated);
        $this->listFiles('-', $verbs['removed'], $report->removed);

        foreach ($report->conflicts as $file) {
            $this->line(sprintf(
                '  ! %s was modified by you and was left alone; the new version %s as %s.new',
                $file,
                $check ? 'would be saved' : 'was saved',
                $file,
            ));
        }

        foreach ($report->kept as $file) {
            $this->line(sprintf('  ! %s is no longer part of Texyla but was modified by you; kept', $file));
        }

        foreach ($report->warnings as $warning) {
            $this->line('  ! ' . $warning);
        }

        $this->line(sprintf(
            'Done: %d created, %d updated, %d removed, %d unchanged, %d conflict(s).',
            count($report->created),
            count($report->updated),
            count($report->removed),
            count($report->unchanged),
            count($report->conflicts) + count($report->kept),
        ));

        if ($report->iconsSkipped > 0) {
            $this->line(sprintf(
                'Icons: %d published, %d unused ones skipped (--all-icons publishes every icon, --icon=NAME adds one).',
                $report->iconsPublished,
                $report->iconsSkipped,
            ));
        }

        if ($report->hasConflicts()) {
            $this->line('Review the files marked with "!" or run with --force to overwrite them.');
        }
    }

    /**
     * Lists files; with a larger count, only the first ones and the number
     * of the rest.
     *
     * @param list<string> $files
     */
    private function listFiles(string $mark, string $verb, array $files): void
    {
        foreach (array_slice($files, 0, self::LIST_LIMIT) as $file) {
            $this->line(sprintf('  %s %s (%s)', $mark, $file, $verb));
        }

        $more = count($files) - self::LIST_LIMIT;

        if ($more > 0) {
            $this->line(sprintf('  %s … and %d more (%s)', $mark, $more, $verb));
        }
    }

    private function line(string $line): void
    {
        ($this->write)($line);
    }
}
