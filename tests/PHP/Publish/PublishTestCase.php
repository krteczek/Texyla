<?php

declare(strict_types=1);

namespace Texyla\Tests\Publish;

use PHPUnit\Framework\TestCase;

/**
 * Shared base: a temporary "project" with `vendor/` and `public/`.
 */
abstract class PublishTestCase extends TestCase
{
    protected string $project;

    protected function setUp(): void
    {
        $this->project = sys_get_temp_dir() . '/texyla-publish-' . bin2hex(random_bytes(6));

        mkdir($this->project . '/vendor', 0775, true);
        mkdir($this->project . '/public', 0775, true);
        file_put_contents($this->project . '/vendor/autoload.php', "<?php\n");
    }

    protected function tearDown(): void
    {
        $this->removeDirectory($this->project);
    }

    protected function libraryRoot(): string
    {
        return dirname(__DIR__, 3) . '/Texyla';
    }

    protected function vendorDir(): string
    {
        return $this->project . '/vendor';
    }

    protected function target(): string
    {
        return $this->project . '/public/texyla';
    }

    protected function read(string $relative): string
    {
        $content = file_get_contents($this->target() . '/' . $relative);
        self::assertIsString($content);

        return $content;
    }

    private function removeDirectory(string $directory): void
    {
        if (!is_dir($directory)) {
            return;
        }

        $items = scandir($directory);

        foreach (array_diff($items === false ? [] : $items, ['.', '..']) as $item) {
            $path = $directory . '/' . $item;

            if (is_link($path)) {
                // A symlink to a directory is deleted on Windows via rmdir, not unlink
                // (is_dir() returns false on it, though).
                if (DIRECTORY_SEPARATOR === '\\' && @rmdir($path)) {
                    continue;
                }

                unlink($path);
            } elseif (is_dir($path)) {
                $this->removeDirectory($path);
            } else {
                unlink($path);
            }
        }

        rmdir($directory);
    }
}
