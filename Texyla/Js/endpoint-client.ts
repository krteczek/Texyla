import type {
  TexylaConfigPayload,
  TexylaEndpointResponse,
} from './types.js';
import { getEndpointRequestContentType } from './endpoint-content-type.js';

/**
 * HTTP client for communicating with the PHP endpoint.
 *
 * Sends a request, processes the response and returns it as a
 * TexylaEndpointResponse. Errors (HTTP, JSON, contract) are thrown as
 * EndpointClientError.
 */

/** Supported version of the endpoint JSON contract. */
const SUPPORTED_CONTRACT_VERSION = 2;

/** Timeout for waiting for the endpoint response; after it, the request is aborted. */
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
 * Sends a request to the endpoint and returns the response.
 *
 * @throws EndpointClientError on an HTTP error, invalid JSON or an invalid contract
 */
export async function requestPreview(
  endpoint: string,
  request: EndpointRequest,
  signal: AbortSignal,
): Promise<TexylaEndpointResponse> {
  // A dedicated controller combines the caller's abort with the timeout
  // so that a stuck endpoint does not leave the preview hanging forever.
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
      // Both the timeout and the caller's abort can arrive while reading the
      // response body; they must not be mistaken for invalid JSON.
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

    // The contract ties the HTTP status to the response content:
    //   200 — success: true, html a string, messages.error empty;
    //   422 — success: true, html a string (the HTML was produced despite
    //         configuration errors), messages.error non-empty;
    //   other statuses — success: false, html: null,
    //         messages.error non-empty.
    // A structured error response (e.g. 400 with a code and params) is
    // returned to the caller so it can show the specific localized reason
    // instead of a generic HTTP error. A response whose content does not
    // match the status violates the contract.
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
 * The response content matches the HTTP status per the contract: 200 and 422 carry
 * success: true and HTML (422 additionally a non-empty messages.error, 200 an empty one),
 * other statuses success: false, html: null and a non-empty messages.error.
 * The success/html relationship has already been checked by isValidResponse().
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

/** The response carries a numeric contract version that the client does not support. */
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
  // Contract: success:true carries html as a string (even an empty one),
  // success:false carries html: null.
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

/** `params` is optional; when present, it must be an object with strings or numbers. */
function isValidParams(params: unknown): boolean {
  if (params === undefined) return true;
  if (typeof params !== 'object' || params === null || Array.isArray(params)) {
    return false;
  }

  return Object.values(params).every(
    (value) => typeof value === 'string' || typeof value === 'number',
  );
}