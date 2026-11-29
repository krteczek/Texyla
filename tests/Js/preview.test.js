import { describe, it, expect, beforeEach, vi } from 'vitest';

function baseConfig() {
    return {
        allowedSyntax: {},
        config: {},
        htmlPolicy: {},
    };
}

let moduleCounter = 0;

async function setupEditor(config, attrs = {}) {
    window.TexylaButtons = {};
    window.TexylaOrder = [];

    document.body.innerHTML = '';

    const ta = document.createElement('textarea');
    ta.setAttribute('data-texyla', '1');
    ta.setAttribute('data-texyla-config', JSON.stringify(config));
    ta.setAttribute('data-endpoint', attrs.endpoint || '/texyla/preview');
    ta.setAttribute('data-theme', attrs.theme || 'default');
    ta.setAttribute('data-assets-base', attrs.assetsBase || '/texyla');
    ta.value = 'Hello';
    document.body.appendChild(ta);

    await import('../../Texyla/Js/texyla.js?t=' + (++moduleCounter));
    await new Promise((resolve) => setTimeout(resolve, 0));

    return ta;
}

describe('Texyla preview', () => {
    beforeEach(() => {
        document.body.innerHTML = '';
        vi.resetModules();
        vi.restoreAllMocks();
    });

    it('sends correct request and renders HTML on success', async () => {
        const fetchMock = vi.fn().mockResolvedValue({
            ok: true,
            json: async () => ({
                version: 1,
                success: true,
                html: '<p>Hello</p>',
                errors: [],
                warnings: [],
            }),
        });
        global.fetch = fetchMock;

        await setupEditor(baseConfig(), { endpoint: '/texyla/preview' });

        const btn = document.querySelector('.texyla-preview-btn');
        btn.click();

        await new Promise((resolve) => setTimeout(resolve, 0));

        expect(fetchMock).toHaveBeenCalledOnce();
        const [url, options] = fetchMock.mock.calls[0];
        expect(url).toBe('/texyla/preview');
        expect(options.method).toBe('POST');

        const body = JSON.parse(options.body);
        expect(body.version).toBe(1);
        expect(body.text).toBe('Hello');
        expect(body.texyConfig).toEqual(baseConfig());

        expect(document.querySelector('.texyla-preview-rendered').innerHTML).toBe('<p>Hello</p>');
    });

    it('shows error on HTTP failure and preserves textarea content', async () => {
        global.fetch = vi.fn().mockResolvedValue({
            ok: false,
            status: 500,
            statusText: 'Internal Server Error',
        });

        const ta = await setupEditor(baseConfig(), { endpoint: '/texyla/preview' });
        ta.value = 'Draft text';

        document.querySelector('.texyla-preview-btn').click();
        await new Promise((resolve) => setTimeout(resolve, 0));

        expect(document.querySelector('.texyla-error')).not.toBeNull();
        expect(ta.value).toBe('Draft text');
    });

    it('shows error on invalid JSON response', async () => {
        global.fetch = vi.fn().mockResolvedValue({
            ok: true,
            json: async () => { throw new Error('bad json'); },
        });

        await setupEditor(baseConfig(), { endpoint: '/texyla/preview' });
        document.querySelector('.texyla-preview-btn').click();
        await new Promise((resolve) => setTimeout(resolve, 0));

        expect(document.querySelector('.texyla-error')).not.toBeNull();
    });

    it('shows error on unsuccessful response', async () => {
        global.fetch = vi.fn().mockResolvedValue({
            ok: true,
            json: async () => ({
                version: 1,
                success: false,
                html: null,
                errors: [{ code: 'INVALID_CONFIG', message: 'Bad config' }],
                warnings: [],
            }),
        });

        await setupEditor(baseConfig(), { endpoint: '/texyla/preview' });
        document.querySelector('.texyla-preview-btn').click();
        await new Promise((resolve) => setTimeout(resolve, 0));

        expect(document.querySelector('.texyla-error')).not.toBeNull();
        expect(document.querySelector('.texyla-error').textContent).toContain('INVALID_CONFIG');
    });
});