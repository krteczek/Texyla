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
  let response: Response;

  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': getEndpointRequestContentType() },
      body: JSON.stringify({
        version: 1,
        text: request.text,
        texyConfig: request.texyConfig,
      }),
      signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    throw new EndpointClientError(
      'ENDPOINT_NETWORK_ERROR',
      'Could not connect to the endpoint.',
    );
  }

  // 422 je platná odpověď s HTML a messages — nechybová.
  // Ostatní 4xx/5xx jsou chyby.
  if (!response.ok && response.status !== 422) {
    throw new EndpointClientError(
      'ENDPOINT_HTTP_ERROR',
      `The endpoint returned HTTP ${response.status}.`,
    );
  }

  let data: unknown;

  try {
    data = await response.json();
  } catch {
    throw new EndpointClientError(
      'ENDPOINT_INVALID_JSON',
      'Invalid JSON in the endpoint response.',
    );
  }

  if (!isValidResponse(data)) {
    throw new EndpointClientError(
      'ENDPOINT_INVALID_CONTRACT',
      'The endpoint response does not follow the contract.',
    );
  }

  return data;
}

function isValidResponse(value: unknown): value is TexylaEndpointResponse {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;

  if (typeof v.version !== 'number') return false;
  if (typeof v.success !== 'boolean') return false;
  if (v.html !== null && typeof v.html !== 'string') return false;
  if (typeof v.messages !== 'object' || v.messages === null) return false;

  const messages = v.messages as Record<string, unknown>;
  if (!Array.isArray(messages.error)) return false;
  if (!Array.isArray(messages.warning)) return false;

  for (const err of messages.error) {
    if (typeof err !== 'object' || err === null) return false;
    if (typeof (err as any).code !== 'string') return false;
    if (typeof (err as any).message !== 'string') return false;
  }

  for (const w of messages.warning) {
    if (typeof w !== 'object' || w === null) return false;
    if (typeof (w as any).code !== 'string') return false;
    if (typeof (w as any).message !== 'string') return false;
  }

  return true;
}