import { describe, it, expect, beforeEach } from 'vitest';

function createTextarea(config) {
    const ta = document.createElement('textarea');
    ta.setAttribute('data-texyla', '1');
    ta.setAttribute('data-texyla-config', JSON.stringify(config));
    document.body.appendChild(ta);
    return ta;
}

function baseConfig(overrides = {}) {
    return {
        version: 1,
        editor: {
            buttons: [],
            theme: 'default',
            endpointUrl: '/texyla/preview',
            assetsBaseUrl: '/texyla',
            debug: false,
        },
        texy: {
            allowedSyntax: {
                'phrase/strong': true,
                'phrase/em': true,
            },
            htmlPolicy: {},
            config: {},
        },
        ...overrides,
    };
}

describe('Texyla editor', () => {
    beforeEach(() => {
        document.body.innerHTML = '';
    });

    it('initializes editor over textarea with data-texyla attribute', async () => {
        window.TexylaButtons = {
            'phrase/strong': { label: 'B', marker: '**', title: 'Tučné' },
            'phrase/em': { label: 'I', marker: '*', title: 'Kurzíva' },
        };
        window.TexylaOrder = ['phrase/strong', 'phrase/em'];

        createTextarea(baseConfig());
        await import('../../Texyla/Js/texyla.js');

        await new Promise((resolve) => setTimeout(resolve, 0));

        expect(document.querySelector('.texyla-wrap')).not.toBeNull();
        expect(document.querySelectorAll('.texyla-toolbar__btn').length).toBe(2);
    });

    it('shows notice for missing config', async () => {
        window.TexylaButtons = {};
        window.TexylaOrder = [];

        const ta = document.createElement('textarea');
        ta.setAttribute('data-texyla', '1');
        document.body.appendChild(ta);

        await import('../../Texyla/Js/texyla.js?missing');
        await new Promise((resolve) => setTimeout(resolve, 0));

        expect(document.querySelector('.texyla-notice')).not.toBeNull();
    });

    it('shows notice for invalid JSON config', async () => {
        window.TexylaButtons = {};
        window.TexylaOrder = [];

        const ta = document.createElement('textarea');
        ta.setAttribute('data-texyla', '1');
        ta.setAttribute('data-texyla-config', '{not json');
        document.body.appendChild(ta);

        await import('../../Texyla/Js/texyla.js?invalid');
        await new Promise((resolve) => setTimeout(resolve, 0));

        expect(document.querySelector('.texyla-notice')).not.toBeNull();
    });
});