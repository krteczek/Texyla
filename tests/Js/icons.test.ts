import { describe, it, expect } from 'vitest';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { getButtons } from '../../Texyla/Js/button-registry.js';

const THEME_DIR = join(process.cwd(), 'Texyla', 'themes', 'classic');
const PNG_DIR = join(THEME_DIR, 'icons');
const SVG_DIR = join(THEME_DIR, 'icons-svg');

/**
 * Golden map: every button has exactly this icon (or null).
 * The path is relative to the theme root, so a subfolder counts too.
 */
const GOLDEN_ICONS: Record<string, string | null> = {
  h1: 'icons-svg/Text heading 1.svg',
  h2: 'icons-svg/Text heading 2.svg',
  h3: 'icons-svg/Text heading 3.svg',
  h4: 'icons-svg/Text heading 4.svg',
  bold: 'icons-svg/Text bold.svg',
  italic: 'icons-svg/Text italic.svg',
  'bold-italic': null,
  inserted: 'icons-svg/Text underline.svg',
  span: 'icons-svg/Style.svg',
  'inline-quote': 'icons-svg/Comments.svg',
  'list-bullet': 'icons-svg/Text list bullets.svg',
  'list-decimal': 'icons-svg/Text list numbers.svg',
  'list-roman': 'icons-svg/Text list roman.svg',
  'list-alpha': 'icons-svg/Text list alpha.svg',
  'list-definition': 'icons-svg/Text indent.svg',
  link: 'icons-svg/Link.svg',
  quicklink: 'icons-svg/Link add.svg',
  wikilink: 'icons-svg/World link.svg',
  'markdown-link': 'icons-svg/Link go.svg',
  'reference-link': 'icons-svg/Anchor.svg',
  image: 'icons-svg/Picture.svg',
  'image-reference': 'icons-svg/Picture link.svg',
  table: 'icons-svg/Table.svg',
  'block-div': 'icons-svg/Layout.svg',
  'block-html': 'icons-svg/HTML.svg',
  blockquote: 'icons-svg/Comment.svg',
  'block-text': 'icons-svg/Page white text.svg',
  'block-comment': 'icons-svg/Lightbulb.svg',
  'block-code': 'icons-svg/Script.svg',
  'fenced-code': 'icons-svg/Script code.svg',
  'inline-code': 'icons-svg/Page white code.svg',
  superscript: 'icons-svg/Text superscript.svg',
  subscript: 'icons-svg/Text subscript.svg',
  deleted: 'icons-svg/Text strikethrough.svg',
  acronym: 'icons-svg/Text smallcaps.svg',
  horizline: 'icons-svg/Text horizontalrule.svg',
  notexy: 'icons-svg/Pencil.svg',
  'heading-surrounded': null,
};

describe('ikony tlačítek', () => {
  it('každá ikona z mapy existuje ve složce classic tématu', () => {
    for (const button of getButtons()) {
      if (button.icon === null) continue;

      expect(
        existsSync(join(THEME_DIR, button.icon)),
        `tlačítko ${button.id}: chybí ${button.icon}`,
      ).toBe(true);
    }
  });

  it('mapování tlačítek na ikony odpovídá zlaté mapě', () => {
    for (const button of getButtons()) {
      expect(GOLDEN_ICONS[button.id], `tlačítko ${button.id}`).toBeDefined();
      expect(button.icon, `tlačítko ${button.id}`).toBe(
        GOLDEN_ICONS[button.id],
      );
    }
  });

  it('sada obsahuje všech 57 původních PNG a nové h5/h6', () => {
    const icons = readdirSync(PNG_DIR).filter((name) =>
      name.toLowerCase().endsWith('.png'),
    );

    expect(icons).toHaveLength(59);
    expect(icons).toContain('h5.png');
    expect(icons).toContain('h6.png');
  });

  it('systémové ikony a vlajky existují', () => {
    expect(existsSync(join(SVG_DIR, 'Error.svg'))).toBe(true);
    expect(existsSync(join(THEME_DIR, 'flags', 'cs.svg'))).toBe(true);
    expect(existsSync(join(THEME_DIR, 'flags', 'en.svg'))).toBe(true);
    expect(existsSync(join(THEME_DIR, 'flags', 'sk.svg'))).toBe(true);
  });

  it.each(['classic', 'light', 'modern'])(
    'téma %s má ikonu pro každé tlačítko, systémové ikony a vlajky',
    (theme) => {
      const dir = join(process.cwd(), 'Texyla', 'themes', theme);

      for (const button of getButtons()) {
        if (button.icon === null) continue;

        expect(
          existsSync(join(dir, button.icon)),
          `${theme}/${button.id}: chybí ${button.icon}`,
        ).toBe(true);
      }

      expect(existsSync(join(dir, 'icons-svg', 'Error.svg'))).toBe(true);
      expect(existsSync(join(dir, 'flags', 'cs.svg'))).toBe(true);
      expect(existsSync(join(dir, 'flags', 'en.svg'))).toBe(true);
      expect(existsSync(join(dir, 'flags', 'sk.svg'))).toBe(true);
      expect(existsSync(join(dir, 'theme.css'))).toBe(true);
    },
  );

  it('hlavičky h1–h6 mají SVG ikonu', () => {
    for (let level = 1; level <= 6; level++) {
      expect(
        existsSync(join(SVG_DIR, `Text heading ${level}.svg`)),
        `Text heading ${level}.svg`,
      ).toBe(true);
    }
  });
});
