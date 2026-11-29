import { describe, it, expect, beforeEach, vi } from 'vitest';

function createTextarea(config, attrs = {}) {
    const ta = document.createElement('textarea');
    ta.setAttribute('data-texyla', '1');
    ta.setAttribute('data-texyla-config', JSON.stringify(config));
    ta.setAttribute('data-endpoint', attrs.endpoint || '/texyla/preview');
    ta.setAttribute('data-theme', attrs.theme || 'default');
    ta.setAttribute('data-assets-base', attrs.assetsBase || '/texyla');
    document.body.appendChild(ta);
    return ta;
}

function baseConfig(overrides = {}) {
    return {
        allowedSyntax: {
            'phrase/strong': true,
            'phrase/em': true,
        },
        config: {},
        htmlPolicy: {},
        ...overrides,
    };
}

let moduleCounter = 0;

async function loadTexyla() {
    await import('../../Texyla/Js/texyla.js?t=' + (++moduleCounter));
    await new Promise((resolve) => setTimeout(resolve, 0));
}

describe('Texyla editor', () => {
    beforeEach(() => {
        document.body.innerHTML = '';
        vi.resetModules();
    });

    it('initializes editor over textarea with data-texyla attribute', async () => {
        window.TexylaButtons = {
            'phrase/strong': { label: 'B', marker: '**', title: 'Tučné' },
            'phrase/em': { label: 'I', marker: '*', title: 'Kurzíva' },
        };
        window.TexylaOrder = ['phrase/strong', 'phrase/em'];

        createTextarea(baseConfig());
        await loadTexyla();

        expect(document.querySelector('.texyla-wrap')).not.toBeNull();
        expect(document.querySelectorAll('.texyla-toolbar__btn').length).toBe(2);
    });

    it('shows notice for missing config', async () => {
        window.TexylaButtons = {};
        window.TexylaOrder = [];

        const ta = document.createElement('textarea');
        ta.setAttribute('data-texyla', '1');
        document.body.appendChild(ta);

        await loadTexyla();

        expect(document.querySelector('.texyla-notice')).not.toBeNull();
    });

    it('shows notice for invalid JSON config', async () => {
        window.TexylaButtons = {};
        window.TexylaOrder = [];

        const ta = document.createElement('textarea');
        ta.setAttribute('data-texyla', '1');
        ta.setAttribute('data-texyla-config', '{not json');
        document.body.appendChild(ta);

        await loadTexyla();

        expect(document.querySelector('.texyla-notice')).not.toBeNull();
    });
});