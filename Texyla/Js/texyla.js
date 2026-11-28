/**
 * Texyla – editor k textarey pro Texy! syntaxi.
 *
 * Toolbar se generuje dynamicky z data-texyla-config (config.texy.allowedSyntax).
 * Mapa tlačítek a jejich pořadí se načítá z buttons.js a order.js.
 *
 * Komunikace s PHP endpointem: JSON kontrakt verze 1
 *   request:  { version: 1, text: string, texyConfig: object }
 *   response: { version: 1, success: boolean, html: string|null, errors: array, warnings: array }
 */
(function () {
    'use strict';

    var BUTTONS = window.TexylaButtons || {};
    var ORDER = window.TexylaOrder || [];

    var PAIR_MARKERS = {
        '**': true,
        '*': true,
        '`': true,
        '//': true,
        '^^': true,
        '__': true,
        '++': true,
        '--': true,
    };

    var CONTRACT_VERSION = 1;

    // -----------------------------------------------------------------------
    // Podpora prohlížeče
    // -----------------------------------------------------------------------

    function isTexylaSupported() {
        return !!(
            window.fetch &&
            window.Promise &&
            Object.assign &&
            document.body &&
            document.body.dataset &&
            typeof document.querySelectorAll === 'function'
        );
    }

    function showLegacyNotice() {
        document.querySelectorAll('textarea[data-texyla]').forEach(function (ta) {
            var prev = ta.previousElementSibling;
            if (prev && prev.classList && prev.classList.contains('texyla-legacy-notice')) {
                return;
            }
            var note = document.createElement('p');
            note.className = 'texyla-legacy-notice';
            note.setAttribute('role', 'status');
            note.textContent =
                'Váš prohlížeč je zastaralý. Editor Texyla není k dispozici; ' +
                'můžete psát přímo do pole níže (Texy! syntax). ' +
                'Pro plný editor použijte aktuální Chrome, Firefox, Edge nebo Safari.';
            ta.parentNode.insertBefore(note, ta);
        });
    }

    // -----------------------------------------------------------------------
    // Téma
    // -----------------------------------------------------------------------

    function loadTheme(assetsBaseUrl, theme) {
        var href = assetsBaseUrl.replace(/\/$/, '') + '/themes/' + theme + '/theme.css';
        if (document.querySelector('link[data-texyla-theme="' + theme + '"]')) {
            return;
        }
        var link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = href;
        link.dataset.texylaTheme = theme;
        document.head.appendChild(link);
    }

    // -----------------------------------------------------------------------
    // Vkládání markerů
    // -----------------------------------------------------------------------

    function wrapOrInsert(textarea, marker) {
        var start = textarea.selectionStart;
        var end = textarea.selectionEnd;
        var value = textarea.value;
        var selected = value.slice(start, end);

        var insert = '';
        var cursor = start;

        if (marker === 'LINK') {
            var text = selected || 'text';
            insert = '"' + text + '":[https://]';
            cursor = start + insert.length - 1;
        } else if (marker === 'URL') {
            insert = 'https://';
            cursor = start + insert.length;
        } else if (marker === 'EMAIL') {
            insert = 'user@example.com';
            cursor = start + insert.length;
        } else if (marker === 'IMAGE') {
            insert = '[* https:// .(popisek) *]';
            cursor = start + 3;
        } else if (marker === 'FIGURE') {
            insert = '[* https:// .(popisek) *] *** Popisek';
            cursor = start + 3;
        } else if (marker === 'CODE') {
            insert = '/---code\n' + (selected || '') + '\n\\---';
            cursor = start + ('/---code\n').length;
        } else if (marker === 'PRE') {
            insert = '/---pre\n' + (selected || '') + '\n\\---';
            cursor = start + ('/---pre\n').length;
        } else if (marker === 'TABLE') {
            insert = '| sloupec 1 | sloupec 2\n|-----------|----------\n| buňka     | buňka';
            cursor = start + 2;
        } else if (marker === 'DEF') {
            insert = 'termín:\n  - vysvětlení';
            cursor = start + 2;
        } else if (marker === 'EMO') {
            insert = ':-)';
            cursor = start + insert.length;
        } else if (PAIR_MARKERS[marker]) {
            if (selected) {
                insert = marker + selected + marker;
                cursor = start + insert.length;
            } else {
                insert = marker + marker;
                cursor = start + marker.length;
            }
        } else {
            // Prefix marker (např. "### ", "> ", "- ")
            if (selected && selected.indexOf('\n') !== -1) {
                insert = selected
                    .split('\n')
                    .map(function (line) { return marker + line; })
                    .join('\n');
            } else if (selected) {
                insert = marker + selected;
            } else {
                insert = marker;
            }
            cursor = start + insert.length;
        }

        textarea.value = value.slice(0, start) + insert + value.slice(end);
        textarea.focus();

        var fullText = textarea.value;
        textarea.value = fullText.substring(0, cursor);
        var scrollHeight = textarea.scrollHeight;
        textarea.value = fullText;

        var scrollTop = scrollHeight;
        var textareaHeight = textarea.clientHeight;
        if (scrollTop > textareaHeight) {
            scrollTop -= textareaHeight / 2;
        } else {
            scrollTop = 0;
        }
        textarea.scrollTop = scrollTop;

        textarea.setSelectionRange(cursor, cursor);
        textarea.dispatchEvent(new Event('input', { bubbles: true }));
    }

    // -----------------------------------------------------------------------
    // Toolbar
    // -----------------------------------------------------------------------

    function makeButton(def) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'texyla-toolbar__btn';
        b.title = def.title;
        b.textContent = def.label;
        return b;
    }

    function buildToolbar(allowed, textarea) {
        var bar = document.createElement('div');
        bar.className = 'texyla-toolbar';
        bar.setAttribute('role', 'toolbar');

        var count = 0;

        for (var i = 0; i < ORDER.length; i++) {
            var key = ORDER[i];
            if (!allowed[key]) {
                continue;
            }
            var def = BUTTONS[key];
            if (!def) {
                continue;
            }
            var btn = makeButton(def);
            btn.dataset.id = key;
            btn.addEventListener('click', (function (marker) {
                return function (e) {
                    e.preventDefault();
                    wrapOrInsert(textarea, marker);
                };
            })(def.marker));
            bar.appendChild(btn);
            count++;
        }

        return { bar: bar, count: count };
    }

    // -----------------------------------------------------------------------
    // Validace konfigurace
    // -----------------------------------------------------------------------

    function parseConfig(textarea) {
        var raw = textarea.dataset.texylaConfig;

        if (raw === undefined) {
            return { config: null, state: 'missing' };
        }
        if (raw.trim() === '') {
            return { config: null, state: 'empty' };
        }

        var config;
        try {
            config = JSON.parse(raw);
        } catch (e) {
            return { config: null, state: 'invalid-json' };
        }

        if (typeof config !== 'object' || config === null || Array.isArray(config)) {
            return { config: null, state: 'not-object' };
        }
        if (config.version !== CONTRACT_VERSION) {
            return { config: config, state: 'unsupported-version' };
        }
        if (typeof config.texy !== 'object' || config.texy === null || Array.isArray(config.texy)) {
            return { config: config, state: 'missing-texy' };
        }
        if (typeof config.texy.allowedSyntax !== 'object' || config.texy.allowedSyntax === null || Array.isArray(config.texy.allowedSyntax)) {
            return { config: config, state: 'invalid-allowed-syntax' };
        }

        return { config: config, state: null };
    }

    function buildNotice(state) {
        var notice = document.createElement('p');
        notice.className = 'texyla-notice';

        var messages = {
            'missing': 'Konfigurace Texy nebyla načtena. Aplikace nepředala data-texyla-config.',
            'empty': 'Konfigurace Texy je prázdná. Aplikace předala prázdný data-texyla-config.',
            'invalid-json': 'Konfigurace Texy je neplatná (data-texyla-config nelze parsovat jako JSON).',
            'not-object': 'Konfigurace Texy nemá správný tvar (očekáván objekt).',
            'unsupported-version': 'Konfigurace Texy má nepodporovanou verzi kontraktu.',
            'missing-texy': 'Konfigurace Texy neobsahuje klíč "texy".',
            'invalid-allowed-syntax': 'Konfigurace Texy má neplatný klíč "texy.allowedSyntax" (očekáván objekt).',
        };

        notice.textContent = messages[state] || 'Konfigurace Texy je neplatná.';
        return notice;
    }

    // -----------------------------------------------------------------------
    // Náhled
    // -----------------------------------------------------------------------

    function createPreviewUI(textarea, toolbar, notice, theme) {
        var wrap = document.createElement('div');
        wrap.className = 'texyla-wrap texyla-theme-' + theme;

        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'texyla-preview-btn';
        btn.textContent = 'Náhled';

        var preview = document.createElement('div');
        preview.className = 'texyla-preview';
        preview.hidden = true;

        var parent = textarea.parentNode;
        parent.insertBefore(wrap, textarea);

        wrap.appendChild(notice || toolbar);
        wrap.appendChild(textarea);
        wrap.appendChild(btn);
        wrap.appendChild(preview);

        return { btn: btn, preview: preview, toolbar: toolbar, notice: notice };
    }

    async function fetchPreview(endpoint, source, texyConfig) {
        var res = await fetch(endpoint, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Accept': 'application/json',
            },
            body: JSON.stringify({
                version: CONTRACT_VERSION,
                text: source,
                texyConfig: texyConfig,
            }),
        });

        if (!res.ok) {
            throw new Error('HTTP ' + res.status + ' ' + res.statusText);
        }

        var data;
        try {
            data = await res.json();
        } catch (e) {
            throw new Error('Neplatná JSON odpověď serveru.');
        }

        if (typeof data !== 'object' || data === null) {
            throw new Error('Neplatná struktura odpovědi serveru.');
        }
        if (data.version !== CONTRACT_VERSION) {
            throw new Error('Nepodporovaná verze odpovědi: ' + data.version);
        }
        if (data.success !== true) {
            var messages = Array.isArray(data.errors)
                ? data.errors.map(function (e) {
                    return (e && e.code ? e.code : '?') + ': ' + (e && e.message ? e.message : '?');
                }).join('; ')
                : 'Neznámá chyba';
            throw new Error(messages);
        }

        return typeof data.html === 'string' ? data.html : '';
    }

    // -----------------------------------------------------------------------
    // Inicializace jedné textarey
    // -----------------------------------------------------------------------

    function init(textarea) {
        var parsed = parseConfig(textarea);
        var config = parsed.config;
        var configState = parsed.state;

        var editorConfig = (config && config.editor) ? config.editor : {};
        var theme = editorConfig.theme || 'default';
        var endpoint = editorConfig.endpointUrl || '/texyla/preview';
        var assetsBaseUrl = editorConfig.assetsBaseUrl || '/texyla';
        var debug = editorConfig.debug === true;

        var allowed = (configState === null && config && config.texy && config.texy.allowedSyntax)
            ? config.texy.allowedSyntax
            : {};

        var texyConfig = (config && config.texy) ? config.texy : {};

        loadTheme(assetsBaseUrl, theme);

        var built = buildToolbar(allowed, textarea);
        var toolbar = built.bar;
        var buttonCount = built.count;

        var notice = (configState !== null || buttonCount === 0)
            ? buildNotice(configState || 'no-buttons')
            : null;

        var ui = createPreviewUI(textarea, toolbar, notice, theme);

        var showingPreview = false;

        ui.btn.addEventListener('click', async function () {
            if (showingPreview) {
                ui.preview.hidden = true;
                textarea.hidden = false;
                if (ui.notice) {
                    ui.notice.hidden = false;
                } else {
                    ui.toolbar.hidden = false;
                }
                ui.btn.textContent = 'Náhled';
                showingPreview = false;
                return;
            }

            ui.btn.disabled = true;
            ui.btn.textContent = 'Načítám…';

            try {
                var html = await fetchPreview(endpoint, textarea.value, texyConfig);

                ui.preview.innerHTML = '';
                var rendered = document.createElement('div');
                rendered.className = 'texyla-preview-rendered';
                rendered.innerHTML = html || '<p class="texyla-empty">Žádný obsah</p>';
                ui.preview.appendChild(rendered);

                if (debug) {
                    var label = document.createElement('p');
                    label.className = 'texyla-preview-source-label';
                    label.textContent = 'Vygenerované HTML (debug):';
                    var pre = document.createElement('pre');
                    pre.className = 'texyla-preview-source';
                    pre.textContent = html;
                    ui.preview.appendChild(label);
                    ui.preview.appendChild(pre);
                }

                textarea.hidden = true;
                if (ui.notice) {
                    ui.notice.hidden = true;
                } else {
                    ui.toolbar.hidden = true;
                }
                ui.preview.hidden = false;
                ui.btn.textContent = 'Editovat';
                showingPreview = true;

                textarea.dispatchEvent(new CustomEvent('texyla:preview:success', {
                    bubbles: true,
                    detail: { html: html },
                }));
            } catch (err) {
                ui.preview.innerHTML = '';
                var errorDiv = document.createElement('div');
                errorDiv.className = 'texyla-error';
                var p = document.createElement('p');
                p.textContent = '❌ Chyba náhledu';
                var small = document.createElement('small');
                small.textContent = err && err.message ? err.message : String(err);
                errorDiv.appendChild(p);
                errorDiv.appendChild(small);
                ui.preview.appendChild(errorDiv);
                ui.preview.hidden = false;
                ui.btn.textContent = 'Náhled';

                textarea.dispatchEvent(new CustomEvent('texyla:preview:error', {
                    bubbles: true,
                    detail: { error: err },
                }));
            } finally {
                ui.btn.disabled = false;
            }
        });
    }

    // -----------------------------------------------------------------------
    // Boot
    // -----------------------------------------------------------------------

    function boot() {
        if (!isTexylaSupported()) {
            showLegacyNotice();
            return;
        }
        document.querySelectorAll('textarea[data-texyla]').forEach(init);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot);
    } else {
        boot();
    }
})();