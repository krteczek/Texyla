import type {
  TexylaConfigPayload,
  TexylaEndpointResponse,
} from './types.js';
import { getEndpointRequestContentType } from './endpoint-content-type.js';

/**
 * HTTP klient pro komunikaci s PHP endpointem.
 *
 * Posílá požadavek, zpracovává odpověď a vrací ji jako
 * TexylaEndpointResponse. Chyby (HTTP, JSON, kontrakt) hází jako
 * EndpointClientError.
 */

/** Podporovaná verze JSON kontraktu endpointu. */
const SUPPORTED_CONTRACT_VERSION = 2;

/** Limit čekání na odpověď endpointu; po něm se požadavek zruší. */
export const ENDPOINT_TIMEOUT_MS = 15_000;

export class EndpointClientError extends Error {
  constructor(
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'EndpointClientError';
  }
}

export interface EndpointRequest {
  text: string;
  texyConfig: {
    allowedSyntax: string[];
    config: TexylaConfigPayload['config'];
    htmlPolicy: TexylaConfigPayload['htmlPolicy'];
    urlPolicy: TexylaConfigPayload['urlPolicy'];
    htmlOutput: TexylaConfigPayload['htmlOutput'];
  };
}

/**
 * Odešle požadavek na endpoint a vrátí odpověď.
 *
 * @throws EndpointClientError při HTTP chybě, neplatném JSON nebo neplatném kontraktu
 */
export async function requestPreview(
  endpoint: string,
  request: EndpointRequest,
  signal: AbortSignal,
): Promise<TexylaEndpointResponse> {
  // Vlastní controller spojuje zrušení od volajícího s timeoutem,
  // aby zaseknutý endpoint nenechal náhled viset navždy.
  const controller = new AbortController();
  let timedOut = false;

  const abortFromCaller = (): void => {
    controller.abort(signal.reason);
  };

  if (signal.aborted) {
    abortFromCaller();
  } else {
    signal.addEventListener('abort', abortFromCaller, { once: true });
  }

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, ENDPOINT_TIMEOUT_MS);

  try {
    let response: Response;

    try {
      response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': getEndpointRequestContentType() },
        body: JSON.stringify({
          version: SUPPORTED_CONTRACT_VERSION,
          text: request.text,
          texyConfig: request.texyConfig,
        }),
        signal: controller.signal,
      });
    } catch (err) {
      if (timedOut) {
        throw new EndpointClientError(
          'ENDPOINT_TIMEOUT',
          'The endpoint did not respond in time.',
        );
      }
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw err;
      }
      throw new EndpointClientError(
        'ENDPOINT_NETWORK_ERROR',
        'Could not connect to the endpoint.',
      );
    }

    let data: unknown;
    let parsed = true;

    try {
      data = await response.json();
    } catch (err) {
      // Timeout i zrušení od volajícího mohou přijít až při čtení těla
      // odpovědi; nesmí se zaměnit za neplatný JSON.
      if (timedOut) {
        throw new EndpointClientError(
          'ENDPOINT_TIMEOUT',
          'The endpoint did not respond in time.',
        );
      }
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw err;
      }
      parsed = false;
    }

    // Kontrakt váže HTTP status na obsah odpovědi:
    //   200 — success: true, html řetězec, messages.error prázdné;
    //   422 — success: true, html řetězec (HTML vzniklo i přes chyby
    //         konfigurace), messages.error neprázdné;
    //   ostatní statusy — success: false, html: null,
    //         messages.error neprázdné.
    // Strukturovanou chybovou odpověď (např. 400 s kódem a params)
    // vracíme volajícímu, aby zobrazil konkrétní lokalizovaný důvod
    // místo obecné HTTP chyby. Odpověď, jejíž obsah statusu
    // neodpovídá, kontrakt porušuje.
    if (!parsed) {
      if (response.status === 200 || response.status === 422) {
        throw new EndpointClientError(
          'ENDPOINT_INVALID_JSON',
          'Invalid JSON in the endpoint response.',
        );
      }

      throw new EndpointClientError(
        'ENDPOINT_HTTP_ERROR',
        `The endpoint returned HTTP ${response.status}.`,
      );
    }

    if (hasUnsupportedVersion(data)) {
      if (response.status === 200 || response.status === 422) {
        throw new EndpointClientError(
          'ENDPOINT_INVALID_CONTRACT',
          `Unsupported contract version ${(data as Record<string, unknown>).version}.`,
        );
      }

      throw new EndpointClientError(
        'ENDPOINT_HTTP_ERROR',
        `The endpoint returned HTTP ${response.status}.`,
      );
    }

    if (!isValidResponse(data)) {
      if (response.status === 200 || response.status === 422) {
        throw new EndpointClientError(
          'ENDPOINT_INVALID_CONTRACT',
          'The endpoint response does not follow the contract.',
        );
      }

      throw new EndpointClientError(
        'ENDPOINT_HTTP_ERROR',
        `The endpoint returned HTTP ${response.status}.`,
      );
    }

    if (!statusMatchesContent(response.status, data)) {
      throw new EndpointClientError(
        'ENDPOINT_INVALID_CONTRACT',
        'The endpoint response does not follow the contract.',
      );
    }

    return data;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', abortFromCaller);
  }
}

/**
 * Obsah odpovědi odpovídá HTTP statusu podle kontraktu: 200 a 422 nesou
 * success: true a HTML (422 navíc neprázdné messages.error, 200 prázdné),
 * ostatní statusy success: false, html: null a neprázdné messages.error.
 * Vztah success/html už ověřila isValidResponse().
 */
function statusMatchesContent(
  status: number,
  data: TexylaEndpointResponse,
): boolean {
  if (status === 200) {
    return data.success && data.messages.error.length === 0;
  }
  if (status === 422) {
    return data.success && data.messages.error.length > 0;
  }
  return !data.success && data.messages.error.length > 0;
}

/** Odpověď nese číselnou verzi kontraktu, kterou klient nepodporuje. */
function hasUnsupportedVersion(value: unknown): boolean {
  if (typeof value !== 'object' || value === null) return false;
  const version = (value as Record<string, unknown>).version;

  return typeof version === 'number' && version !== SUPPORTED_CONTRACT_VERSION;
}

function isValidResponse(value: unknown): value is TexylaEndpointResponse {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;

  if (v.version !== SUPPORTED_CONTRACT_VERSION) return false;
  if (typeof v.success !== 'boolean') return false;
  // Kontrakt: success:true nese html jako řetězec (i prázdný),
  // success:false nese html: null.
  if (v.success ? typeof v.html !== 'string' : v.html !== null) return false;
  if (typeof v.messages !== 'object' || v.messages === null) return false;

  const messages = v.messages as Record<string, unknown>;
  if (!Array.isArray(messages.error)) return false;
  if (!Array.isArray(messages.warning)) return false;

  for (const item of [...messages.error, ...messages.warning]) {
    if (typeof item !== 'object' || item === null) return false;
    if (typeof (item as any).code !== 'string') return false;
    if (typeof (item as any).message !== 'string') return false;
    if (!isValidParams((item as any).params)) return false;
  }

  return true;
}

/** `params` je volitelné; když je, musí to být objekt s řetězci nebo čísly. */
function isValidParams(params: unknown): boolean {
  if (params === undefined) return true;
  if (typeof params !== 'object' || params === null || Array.isArray(params)) {
    return false;
  }

  return Object.values(params).every(
    (value) => typeof value === 'string' || typeof value === 'number',
  );
}