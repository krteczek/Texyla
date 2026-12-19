/**
 * Téma instance: cesty k assetům a načtení CSS tématu.
 *
 * Téma ovlivňuje pouze vzhled, nikdy funkčnost. Veškerá rozhodnutí
 * o tom, které téma se použije, dělá PHP část (atribut data-theme);
 * JavaScript je pouze aplikuje.
 */

const DEFAULT_THEME = 'classic';
const DEFAULT_ASSETS_BASE = 'texyla';

/**
 * Povolný název tématu: písmena, číslice, pomlčka a podtržítko.
 * Název jde do cesty k souboru, proto se cokoli jiného odmítne
 * a použije se výchozí téma.
 */
const THEME_NAME_PATTERN = /^[a-z0-9][a-z0-9_-]*$/i;

/** Vrátí bezpečný název tématu. */
export function normalizeThemeName(theme: string | null): string {
  if (theme === null || !THEME_NAME_PATTERN.test(theme)) {
    return DEFAULT_THEME;
  }

  return theme;
}

/**
 * Vrátí základní cestu k assetům bez koncového lomítka.
 * Prázdná hodnota nebo null znamená výchozí cestu.
 */
export function normalizeAssetsBase(base: string | null): string {
  const value = (base ?? '').trim();

  if (value === '') {
    return DEFAULT_ASSETS_BASE;
  }

  return value.replace(/\/+$/, '');
}

/** Cesta k CSS souboru tématu. */
export function themeStylesheetHref(
  assetsBase: string,
  theme: string,
  version: string | null = null,
): string {
  return withVersion(`${assetsBase}/themes/${theme}/theme.css`, version);
}

/**
 * Cesta k ikoně tlačítka daného tématu.
 *
 * `icon` je cesta relativní ke kořeni tématu, takže téma může mít
 * ikony v `icons/`, `icons-svg/` nebo v jiné složce.
 */
export function iconUrl(
  assetsBase: string,
  theme: string,
  icon: string,
  version: string | null = null,
): string {
  return withVersion(`${assetsBase}/themes/${theme}/${icon}`, version);
}

/** Cesta k obecnému assetu knihovny (logo, dokumentace). */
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
 * Připojí verzi assetu jako query parametr.
 *
 * Verze se bere z atributu data-assets-version; v aplikaci se obvykle
 * nastavuje na čas změny souboru, aby prohlížeč po úpravě tématu
 * nesáhl po zastaralé kopii z cache.
 */
function withVersion(url: string, version: string | null): string {
  if (version === null || version === '') {
    return url;
  }

  return `${url}?v=${encodeURIComponent(version)}`;
}

/** Třídy obalového elementu instance. */
export function wrapperClassName(theme: string): string {
  return `texyla-wrap texyla-theme-${theme}`;
}

/**
 * Zajistí, že je CSS tématu na stránce načtené právě jednou.
 *
 * Styly se vkládají jako <link>, takže je prohlížeč může cachovat
 * a stránka může mít téma vložené i staticky v HTML – v tom případě
 * se nic nevkládá.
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

/** Převede href na absolutní URL, aby šlo porovnávat různé zápisy. */
function absoluteUrl(href: string): string {
  try {
    return new URL(href, document.baseURI).href;
  } catch {
    return href;
  }
}
