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
  },
  htmlPolicy: {
    allowedTags: false,
    allowedClasses: false,
    allowedStyles: false,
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
      json: async () => ({
        version: 1,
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
        version: 1,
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

  it('neplatný kontrakt → EndpointClientError', async () => {
    const { requestPreview, EndpointClientError } = await import('../../Texyla/Js/endpoint-client.js');
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ foo: 'bar' }),
    }) as any;

    await expect(requestPreview('http://localhost/endpoint', makeRequest(), new AbortController().signal))
      .rejects.toBeInstanceOf(EndpointClientError);
  });

  it.each([0, 2, 1.5])(
    'nepodporovaná verze kontraktu %s → EndpointClientError',
    async (version) => {
      const { requestPreview, EndpointClientError } = await import('../../Texyla/Js/endpoint-client.js');
      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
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
      json: async () => ({ version: 1, success: true, html: '<p>x</p>', messages }),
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
      error: [{ code: 'E', message: 'x' }],
      warning: [],
    });

    expect(result.messages.error[0]?.params).toBeUndefined();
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
