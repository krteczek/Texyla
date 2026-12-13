<?php

declare(strict_types=1);

namespace Texyla\Publish;

/**
 * Výsledek publikace: co se zapsalo, co zůstalo a co se nepodařilo bezpečně přepsat.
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
     * Soubory upravené uživatelem. Původní zůstaly, nová verze je vedle jako `*.new`.
     *
     * @var list<string>
     */
    public array $conflicts = [];

    /**
     * Zaniklé soubory, které uživatel upravil, takže se nesmazaly.
     *
     * @var list<string>
     */
    public array $kept = [];

    /** @var list<string> */
    public array $warnings = [];

    /** Ikony ze složek motivů, které se publikují. */
    public int $iconsPublished = 0;

    /** Ikony, které nikdo nepoužívá a nepublikují se (viz `--all-icons`). */
    public int $iconsSkipped = 0;

    /** Došlo (nebo v režimu kontroly dojde) ke změně souborů? */
    public function hasChanges(): bool
    {
        return $this->created !== []
            || $this->updated !== []
            || $this->removed !== [];
    }

    /** Je potřeba zásah uživatele? */
    public function hasConflicts(): bool
    {
        return $this->conflicts !== [] || $this->kept !== [];
    }
}
