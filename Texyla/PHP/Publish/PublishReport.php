<?php

declare(strict_types=1);

namespace Texyla\Publish;

/**
 * Publishing result: what was written, what remained, and what could not
 * be safely overwritten.
 */
final class PublishReport
{
    /** @var list<string> */
    public array $created = [];

    /** @var list<string> */
    public array $updated = [];

    /** @var list<string> */
    public array $unchanged = [];

    /** @var list<string> */
    public array $removed = [];

    /**
     * Files modified by the user. The originals remained; the new version
     * is alongside as `*.new`.
     *
     * @var list<string>
     */
    public array $conflicts = [];

    /**
     * Obsolete files that the user had modified, so they were not deleted.
     *
     * @var list<string>
     */
    public array $kept = [];

    /** @var list<string> */
    public array $warnings = [];

    /** Icons from the theme folders that are published. */
    public int $iconsPublished = 0;

    /** Icons that nobody uses and that are not published (see `--all-icons`). */
    public int $iconsSkipped = 0;

    /** Did files change (or, in check mode, would they change)? */
    public function hasChanges(): bool
    {
        return $this->created !== []
            || $this->updated !== []
            || $this->removed !== [];
    }

    /** Is user intervention needed? */
    public function hasConflicts(): bool
    {
        return $this->conflicts !== [] || $this->kept !== [];
    }
}
