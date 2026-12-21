import { describe, it, expect, beforeEach, vi } from 'vitest';
import { JSDOM } from 'jsdom';

let dom: JSDOM;
let window: Window;

beforeEach(() => {
  dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', {
    url: 'http://localhost/',
  });
  window = dom.window as unknown as Window;
  (globalThis as any).window = window;
  (globalThis as any).document = window.document;
  (globalThis as any).fetch = window.fetch;
  (globalThis as any).DOMException = (window as any).DOMException;
  vi.resetModules();
});

const VALID_TEXY_CONFIG = {
  allowedSyntax: [],
  config: {
    locale: 'cs',
    typography: true,
    hyphenation: false,
    hyphenationWordLimit: 0,
    headingTop: 1,
    headingIds: true,
    headingIdPrefix: '',
    mergeLines: true,
    headingBalancing: 'dynamic' as const,
    headingMoreMeansHigher: true,
    locales: { cs: { quotes: ['„', '“', '‚', '‘'] as [string, string, string, string] } },
  },
  htmlPolicy: {
    allowedTags: false,
    allowedClasses: false,
    allowedStyles: false,
  },
  urlPolicy: { linkPattern: null, imagePattern: null },
  htmlOutput: {
    indent: true,
    preserveSpaces: ['pre', 'code'],
    baseIndent: 0,
    lineWrap: 80,
    textAlignClasses: { left: null, right: null, center: null, justify: null },
    verticalAlignClasses: { top: null, middle: null, bottom: null },
    floatClasses: { left: null, right: null },
    obfuscateEmail: true,
    imageParagraphTag: 'div',
    shortenUrls: true,
    emoticonClass: null,
    figureTag: 'figure',
    figureClass: null,
    horizontalRuleClasses: { '-': null, '*': null },
    passHtmlComments: true,
    imageBaseUrl: null,
    linkNoFollow: false,
    linkBaseUrl: null,
    phraseTags: { strong: 'strong', emphasis: 'em', code: 'code' },
  },
};

function makeRequest() {
  return { text: 'hello', texyConfig: VALID_TEXY_CONFIG };
}

describe('endpoint-client', () => {
  it('úspěšná odpověď', async () => {
    const { requestPreview } = await import('../../Texyla/Js/endpoint-client.js');
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        version: 2,
        success: true,
        html: '<p>hello</p>',
        messages: { error: [], warning: [] },
      }),
    }) as any;

    const result = await requestPreview('http://localhost/endpoint', makeRequest(), new AbortController().signal);

    expect(result.success).toBe(true);
    expect(result.html).toBe('<p>hello</p>');
  });

  it('HTTP chyba → EndpointClientError', async () => {
    const { requestPreview, EndpointClientError } = await import('../../Texyla/Js/endpoint-client.js');
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 500,
    }) as any;

    await expect(requestPreview('http://localhost/endpoint', makeRequest(), new AbortController().signal))
      .rejects.toBeInstanceOf(EndpointClientError);
  });

  it('neplatný JSON → EndpointClientError', async () => {
    const { requestPreview, EndpointClientError } = await import('../../Texyla/Js/endpoint-client.js');
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => { throw new Error('invalid'); },
    }) as any;

    await expect(requestPreview('http://localhost/endpoint', makeRequest(), new AbortController().signal))
      .rejects.toBeInstanceOf(EndpointClientError);
  });

  it('HTTP 422 projde (obsahuje HTML a messages)', async () => {
    const { requestPreview } = await import('../../Texyla/Js/endpoint-client.js');
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 422,
      json: async () => ({
        version: 2,
        success: true,
        html: '<p>hello</p>',
        messages: {
          error: [{ code: 'INVALID_TEXY_CONFIG_VALUE', message: 'Něco bylo ignorováno.' }],
          warning: [],
        },
      }),
    }) as any;

    const result = await requestPreview(
      'http://localhost/endpoint',
      makeRequest(),
      new AbortController().signal,
    );

    expect(result.success).toBe(true);
    expect(result.html).toBe('<p>hello</p>');
    expect(result.messages.error.length).toBe(1);
  });

  it.each([
    // 200 must not carry configuration errors (that is 422) or success: false.
    [200, true, '<p>hello</p>', [{ code: 'E', message: 'x' }]],
    [200, false, null, [{ code: 'E', message: 'x' }]],
    // 422 carries success: true and HTML; without errors it is 200.
    [422, false, null, [{ code: 'E', message: 'x' }]],
    [422, true, '<p>hello</p>', []],
    // Other statuses carry success: false, html: null and an error.
    [500, true, '<p>hello</p>', []],
    [400, false, null, []],
    [201, true, '<p>hello</p>', []],
  ])(
    'status %s nesouhlasí s obsahem (success=%s) → ENDPOINT_INVALID_CONTRACT',
    async (status, success, html, error) => {
      const { requestPreview, EndpointClientError } = await import('../../Texyla/Js/endpoint-client.js');
      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: status >= 200 && status < 300,
        status,
        json: async () => ({
          version: 2,
          success,
          html,
          messages: { error, warning: [] },
        }),
      }) as any;

      const err = await requestPreview(
        'http://localhost/endpoint',
        makeRequest(),
        new AbortController().signal,
      ).catch((e: unknown) => e);

      expect(err).toBeInstanceOf(EndpointClientError);
      expect((err as InstanceType<typeof EndpointClientError>).code)
        .toBe('ENDPOINT_INVALID_CONTRACT');
    },
  );

  it('neplatný kontrakt → EndpointClientError', async () => {
    const { requestPreview, EndpointClientError } = await import('../../Texyla/Js/endpoint-client.js');
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ foo: 'bar' }),
    }) as any;

    await expect(requestPreview('http://localhost/endpoint', makeRequest(), new AbortController().signal))
      .rejects.toBeInstanceOf(EndpointClientError);
  });

  it.each([
    { success: true, html: null },
    { success: false, html: '<p>hello</p>' },
  ])(
    'nesouhlasný vztah success/html ($success) → ENDPOINT_INVALID_CONTRACT',
    async ({ success, html }) => {
      const { requestPreview, EndpointClientError } = await import('../../Texyla/Js/endpoint-client.js');
      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          version: 2,
          success,
          html,
          messages: { error: [], warning: [] },
        }),
      }) as any;

      const error = await requestPreview(
        'http://localhost/endpoint',
        makeRequest(),
        new AbortController().signal,
      ).catch((err: unknown) => err);

      expect(error).toBeInstanceOf(EndpointClientError);
      expect((error as InstanceType<typeof EndpointClientError>).code)
        .toBe('ENDPOINT_INVALID_CONTRACT');
    },
  );

  it.each([0, 1, 3, 1.5])(
    'nepodporovaná verze kontraktu %s → EndpointClientError',
    async (version) => {
      const { requestPreview, EndpointClientError } = await import('../../Texyla/Js/endpoint-client.js');
      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          version,
          success: true,
          html: '<p>hello</p>',
          messages: { error: [], warning: [] },
        }),
      }) as any;

      const error = await requestPreview(
        'http://localhost/endpoint',
        makeRequest(),
        new AbortController().signal,
      ).catch((err: unknown) => err);

      expect(error).toBeInstanceOf(EndpointClientError);
      expect((error as InstanceType<typeof EndpointClientError>).code)
        .toBe('ENDPOINT_INVALID_CONTRACT');
      expect((error as Error).message)
        .toBe(`Unsupported contract version ${version}.`);
    },
  );

  it('HTTP chyba se strukturovanou odpovědí vrátí zprávy kontraktu', async () => {
    const { requestPreview } = await import('../../Texyla/Js/endpoint-client.js');
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 400,
      json: async () => ({
        version: 2,
        success: false,
        html: null,
        messages: {
          error: [{
            code: 'INVALID_REQUEST',
            message: 'Field "text" must be a string.',
            params: { reason: 'text_not_string' },
          }],
          warning: [],
        },
      }),
    }) as any;

    const result = await requestPreview(
      'http://localhost/endpoint',
      makeRequest(),
      new AbortController().signal,
    );

    expect(result.success).toBe(false);
    expect(result.messages.error[0]?.code).toBe('INVALID_REQUEST');
    expect(result.messages.error[0]?.params).toEqual({ reason: 'text_not_string' });
  });

  it('HTTP chyba bez platné odpovědi kontraktu → ENDPOINT_HTTP_ERROR', async () => {
    const { requestPreview, EndpointClientError } = await import('../../Texyla/Js/endpoint-client.js');
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 500,
      json: async () => ({ foo: 'bar' }),
    }) as any;

    const error = await requestPreview(
      'http://localhost/endpoint',
      makeRequest(),
      new AbortController().signal,
    ).catch((err: unknown) => err);

    expect(error).toBeInstanceOf(EndpointClientError);
    expect((error as InstanceType<typeof EndpointClientError>).code)
      .toBe('ENDPOINT_HTTP_ERROR');
  });

  it('timeout endpointu → ENDPOINT_TIMEOUT', async () => {
    vi.useFakeTimers();
    try {
      const { requestPreview, EndpointClientError, ENDPOINT_TIMEOUT_MS } =
        await import('../../Texyla/Js/endpoint-client.js');

      globalThis.fetch = vi.fn(
        (_url: string, init: { signal: AbortSignal }) =>
          new Promise((_resolve, reject) => {
            init.signal.addEventListener('abort', () => {
              reject(new DOMException('Aborted', 'AbortError'));
            });
          }),
      ) as any;

      const promise = requestPreview(
        'http://localhost/endpoint',
        makeRequest(),
        new AbortController().signal,
      );
      const assertion = expect(promise).rejects.toMatchObject({
        code: 'ENDPOINT_TIMEOUT',
      });

      await vi.advanceTimersByTimeAsync(ENDPOINT_TIMEOUT_MS);
      await assertion;
      expect(EndpointClientError).toBeDefined();
    } finally {
      vi.useRealTimers();
    }
  });

  it('timeout při čtení těla odpovědi → ENDPOINT_TIMEOUT, ne neplatný JSON', async () => {
    vi.useFakeTimers();
    try {
      const { requestPreview, ENDPOINT_TIMEOUT_MS } =
        await import('../../Texyla/Js/endpoint-client.js');

      globalThis.fetch = vi.fn(
        (_url: string, init: { signal: AbortSignal }) =>
          Promise.resolve({
            ok: true,
            status: 200,
            json: () =>
              new Promise((_resolve, reject) => {
                init.signal.addEventListener('abort', () => {
                  reject(new DOMException('Aborted', 'AbortError'));
                });
              }),
          }),
      ) as any;

      const promise = requestPreview(
        'http://localhost/endpoint',
        makeRequest(),
        new AbortController().signal,
      );
      const assertion = expect(promise).rejects.toMatchObject({
        code: 'ENDPOINT_TIMEOUT',
      });

      await vi.advanceTimersByTimeAsync(ENDPOINT_TIMEOUT_MS);
      await assertion;
    } finally {
      vi.useRealTimers();
    }
  });

  it('network error → EndpointClientError', async () => {
    const { requestPreview, EndpointClientError } = await import('../../Texyla/Js/endpoint-client.js');
    globalThis.fetch = vi.fn().mockRejectedValue(new Error('network')) as any;

    await expect(requestPreview('http://localhost/endpoint', makeRequest(), new AbortController().signal))
      .rejects.toBeInstanceOf(EndpointClientError);
  });
});

describe('endpoint-client: params ve zprávách', () => {
  async function callWith(messages: unknown) {
    const { requestPreview } = await import('../../Texyla/Js/endpoint-client.js');
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ version: 2, success: true, html: '<p>x</p>', messages }),
    }) as any;

    return requestPreview('http://localhost/endpoint', makeRequest(), new AbortController().signal);
  }

  it('přijme zprávu s params (řetězce a čísla)', async () => {
    const result = await callWith({
      error: [],
      warning: [
        { code: 'UNKNOWN_SYNTAX', message: 'x', params: { syntax: 'a/b', max: 6 } },
      ],
    });

    expect(result.messages.warning[0]?.params).toEqual({ syntax: 'a/b', max: 6 });
  });

  it('zpráva bez params je dál platná', async () => {
    const result = await callWith({
      error: [],
      warning: [{ code: 'W', message: 'x' }],
    });

    expect(result.messages.warning[0]?.params).toBeUndefined();
  });

  it.each([
    ['pole místo objektu', ['a']],
    ['null', null],
    ['řetězec', 'a'],
    ['hodnota není řetězec ani číslo', { a: { b: 1 } }],
    ['boolean v hodnotě', { a: true }],
  ])('odmítne neplatné params: %s', async (_name, params) => {
    const { EndpointClientError } = await import('../../Texyla/Js/endpoint-client.js');

    await expect(
      callWith({ error: [], warning: [{ code: 'W', message: 'x', params }] }),
    ).rejects.toBeInstanceOf(EndpointClientError);
  });
});
