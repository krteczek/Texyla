import type { TexylaConfig } from './types.js';

/**
 * Načte konfiguraci z atributu data-texyla-config na textarea.
 * Formát: JSON string.
 */
export function readConfigFromTextarea(textarea: HTMLTextAreaElement): TexylaConfig {
  const raw = textarea.getAttribute('data-texyla-config');
  if (!raw) {
    return { allowedSyntax: [] };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('Neplatný JSON v data-texyla-config.');
  }

  if (!isObject(parsed)) {
    throw new Error('Konfigurace v data-texyla-config musí být objekt.');
  }

  const allowedSyntax = Array.isArray(parsed.allowedSyntax)
    ? (parsed.allowedSyntax as string[])
    : [];

  return {
    ...parsed,
    allowedSyntax
  } as TexylaConfig;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}