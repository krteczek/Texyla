import { describe, it, expect } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * `php bin/texyla publish` publishes only the icons referenced by toolbar.json
 * and the icons from `Texyla/config/required-icons.json`. This test guards
 * that the required-icon list misses no icon the editor code references directly.
 */

const ROOT = process.cwd();
const THEME_DIR = join(ROOT, 'Texyla', 'themes', 'classic');

const required: string[] = (
  JSON.parse(
    readFileSync(join(ROOT, 'Texyla', 'config', 'required-icons.json'), 'utf8')
  ) as { icons: string[] }
).icons;

describe('povinné ikony pro publikaci', () => {
  it('každá povinná ikona existuje v motivu classic', () => {
    for (const icon of required) {
      expect(existsSync(join(THEME_DIR, icon)), icon).toBe(true);
    }
  });

  it('seznam povinných ikon pokrývá všechny ikony, na které odkazuje kód', () => {
    const sources = readdirSync(join(ROOT, 'Texyla', 'Js')).filter((f) =>
      f.endsWith('.ts')
    );
    const found = new Set<string>();

    for (const file of sources) {
      const text = readFileSync(join(ROOT, 'Texyla', 'Js', file), 'utf8');

      // Fixed paths like 'icons-svg/Error.svg' (templates with `${}` are handled below).
      for (const match of text.matchAll(
        /['"`](icons(?:-svg)?\/[^'"`$]+\.(?:svg|png))['"`]/g
      )) {
        found.add(match[1]!);
      }
    }

    expect(found.size).toBeGreaterThan(0);

    for (const icon of found) {
      expect(required, `kód odkazuje na ${icon}`).toContain(icon);
    }
  });

  it('nadpisové ikony skládané v kódu jsou povinné pro všech 6 úrovní', () => {
    for (let level = 1; level <= 6; level++) {
      expect(required).toContain(`icons-svg/Text heading ${level}.svg`);
    }
  });

  it('flagy se publikují celé a jazyky mají vlajku', () => {
    const flags = readdirSync(join(THEME_DIR, 'flags'));

    expect(flags).toContain('cs.svg');
    expect(flags).toContain('en.svg');
    expect(flags).toContain('sk.svg');
  });
});
