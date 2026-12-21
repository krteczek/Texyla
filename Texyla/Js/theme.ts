/**
 * Instance theme: asset paths and loading the theme CSS.
 *
 * The theme affects only appearance, never functionality. All decisions
 * about which theme is used are made by the PHP side (the data-theme attribute);
 * JavaScript only applies it.
 */

const DEFAULT_THEME = 'classic';
const DEFAULT_ASSETS_BASE = 'texyla';

/**
 * Allowed theme name: letters, digits, hyphen and underscore.
 * The name goes into a file path, so anything else is rejected
 * and the default theme is used.
 */
const THEME_NAME_PATTERN = /^[a-z0-9][a-z0-9_-]*$/i;

/** Returns a safe theme name. */
export function normalizeThemeName(theme: string | null): string {
  if (theme === null || !THEME_NAME_PATTERN.test(theme)) {
    return DEFAULT_THEME;
  }

  return theme;
}

/**
 * Returns the base asset path without a trailing slash.
 * An empty value or null means the default path.
 */
export function normalizeAssetsBase(base: string | null): string {
  const value = (base ?? '').trim();

  if (value === '') {
    return DEFAULT_ASSETS_BASE;
  }

  return value.replace(/\/+$/, '');
}

/** Path to the theme CSS file. */
export function themeStylesheetHref(
  assetsBase: string,
  theme: string,
  version: string | null = null,
): string {
  return withVersion(`${assetsBase}/themes/${theme}/theme.css`, version);
}

/**
 * Path to a button icon of the given theme.
 *
 * `icon` is a path relative to the theme root, so a theme can have
 * icons in `icons/`, `icons-svg/` or another folder.
 */
export function iconUrl(
  assetsBase: string,
  theme: string,
  icon: string,
  version: string | null = null,
): string {
  return withVersion(`${assetsBase}/themes/${theme}/${icon}`, version);
}

/** Path to a general library asset (logo, documentation). */
export function assetUrl(
  assetsBase: string,
  path: string,
  version: string | null = null,
): string {
  return withVersion(
    `${assetsBase}/${path.replace(/^\/+/, '')}`,
    version,
  );
}

/**
 * Appends the asset version as a query parameter.
 *
 * The version is taken from the data-assets-version attribute; in an application it is
 * usually set to the file modification time so that after a theme change the browser
 * does not reach for a stale copy from the cache.
 */
function withVersion(url: string, version: string | null): string {
  if (version === null || version === '') {
    return url;
  }

  return `${url}?v=${encodeURIComponent(version)}`;
}

/** Classes of the instance wrapper element. */
export function wrapperClassName(theme: string): string {
  return `texyla-wrap texyla-theme-${theme}`;
}

/**
 * Ensures the theme CSS is loaded on the page exactly once.
 *
 * Styles are inserted as a <link>, so the browser can cache them
 * and the page may also have the theme included statically in HTML – in that case
 * nothing is inserted.
 */
export function ensureThemeStylesheet(
  assetsBase: string,
  theme: string,
  version: string | null = null,
): void {
  const href = themeStylesheetHref(assetsBase, theme, version);
  const target = absoluteUrl(href);

  const links = Array.from(
    document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]'),
  );

  for (const link of links) {
    if (absoluteUrl(link.getAttribute('href') ?? '') === target) {
      return;
    }
  }

  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = href;
  link.dataset.texylaTheme = theme;

  const head = document.head ?? document.documentElement;
  head.appendChild(link);
}

/** Converts an href to an absolute URL so different notations can be compared. */
function absoluteUrl(href: string): string {
  try {
    return new URL(href, document.baseURI).href;
  } catch {
    return href;
  }
}
