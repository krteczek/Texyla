/* Texyla — nová JavaScriptová část. Build: 2026-12-05T00:24:13.809Z */
"use strict";
(() => {
  // Texyla/Js/lifecycle.ts
  var ALLOWED_TRANSITIONS = {
    created: ["initializing", "failed"],
    initializing: ["ready", "failed"],
    ready: ["destroying"],
    destroying: ["destroyed"],
    destroyed: [],
    failed: ["initializing"]
    // opakovaný init po chybě (viz otevřené body)
  };
  var Lifecycle = class {
    constructor() {
      this._state = "created";
    }
    get state() {
      return this._state;
    }
    is(state) {
      return this._state === state;
    }
    /** Provede přechod, nebo vyhodí chybu. */
    transitionTo(next) {
      const allowed = ALLOWED_TRANSITIONS[this._state];
      if (!allowed.includes(next)) {
        throw new Error(`Neplatn\xFD p\u0159echod stavu: ${this._state} \u2192 ${next}`);
      }
      this._state = next;
    }
  };

  // Texyla/Js/endpoint-client.ts
  var EndpointClientError = class extends Error {
    constructor(code, message) {
      super(message);
      this.code = code;
      this.name = "EndpointClientError";
    }
  };
  async function requestPreview(endpoint, request, signal) {
    let response;
    try {
      response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          version: 1,
          text: request.text,
          texyConfig: request.texyConfig
        }),
        signal
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        throw err;
      }
      throw new EndpointClientError(
        "ENDPOINT_NETWORK_ERROR",
        "Nepoda\u0159ilo se p\u0159ipojit k endpointu."
      );
    }
    if (!response.ok && response.status !== 422) {
      throw new EndpointClientError(
        "ENDPOINT_HTTP_ERROR",
        `Endpoint vr\xE1til HTTP ${response.status}.`
      );
    }
    let data;
    try {
      data = await response.json();
    } catch {
      throw new EndpointClientError(
        "ENDPOINT_INVALID_JSON",
        "Neplatn\xFD JSON v odpov\u011Bdi endpointu."
      );
    }
    if (!isValidResponse(data)) {
      throw new EndpointClientError(
        "ENDPOINT_INVALID_CONTRACT",
        "Odpov\u011B\u010F endpointu nem\xE1 platn\xFD kontrakt."
      );
    }
    return data;
  }
  function isValidResponse(value) {
    if (typeof value !== "object" || value === null) return false;
    const v = value;
    if (typeof v.version !== "number") return false;
    if (typeof v.success !== "boolean") return false;
    if (v.html !== null && typeof v.html !== "string") return false;
    if (typeof v.messages !== "object" || v.messages === null) return false;
    const messages = v.messages;
    if (!Array.isArray(messages.error)) return false;
    if (!Array.isArray(messages.warning)) return false;
    for (const err of messages.error) {
      if (typeof err !== "object" || err === null) return false;
      if (typeof err.code !== "string") return false;
      if (typeof err.message !== "string") return false;
    }
    for (const w of messages.warning) {
      if (typeof w !== "object" || w === null) return false;
      if (typeof w.code !== "string") return false;
      if (typeof w.message !== "string") return false;
    }
    return true;
  }

  // Texyla/config/button-map.json
  var button_map_default = {
    buttons: [
      {
        id: "bold",
        glyph: "B",
        labelKey: "button.bold",
        titleKey: "button.bold.title",
        icon: "bold.png",
        group: "format",
        menu: null,
        type: "wrap",
        syntax: ["phrase/strong"],
        enabled: true,
        insert: {
          before: "**",
          after: "**",
          placeholder: "text"
        }
      },
      {
        id: "italic",
        glyph: "I",
        labelKey: "button.italic",
        titleKey: "button.italic.title",
        icon: "italic.png",
        group: "format",
        menu: null,
        type: "wrap",
        syntax: ["phrase/em"],
        enabled: true,
        insert: {
          before: "//",
          after: "//",
          placeholder: "text"
        }
      },
      {
        id: "bold-italic",
        glyph: "BI",
        labelKey: "button.boldItalic",
        titleKey: "button.boldItalic.title",
        icon: null,
        group: "format",
        menu: null,
        type: "wrap",
        syntax: ["phrase/strong+em"],
        enabled: true,
        insert: {
          before: "***",
          after: "***",
          placeholder: "text"
        }
      },
      {
        id: "inserted",
        glyph: "U",
        labelKey: "button.inserted",
        titleKey: "button.inserted.title",
        icon: "text.png",
        group: "format",
        menu: "more-format",
        type: "wrap",
        syntax: ["phrase/ins"],
        enabled: true,
        insert: {
          before: "++",
          after: "++",
          placeholder: "text"
        }
      },
      {
        id: "deleted",
        glyph: "S",
        labelKey: "button.deleted",
        titleKey: "button.deleted.title",
        icon: "del.png",
        group: "format",
        menu: "more-format",
        type: "wrap",
        syntax: ["phrase/del"],
        enabled: true,
        insert: {
          before: "--",
          after: "--",
          placeholder: "text"
        }
      },
      {
        id: "superscript",
        glyph: "x\xB2",
        labelKey: "button.superscript",
        titleKey: "button.superscript.title",
        icon: "sup.png",
        group: "format",
        menu: "more-format",
        type: "wrap",
        syntax: ["phrase/sup"],
        enabled: true,
        insert: {
          before: "^^",
          after: "^^",
          placeholder: "text"
        }
      },
      {
        id: "subscript",
        glyph: "x\u2082",
        labelKey: "button.subscript",
        titleKey: "button.subscript.title",
        icon: "sub.png",
        group: "format",
        menu: "more-format",
        type: "wrap",
        syntax: ["phrase/sub"],
        enabled: true,
        insert: {
          before: "__",
          after: "__",
          placeholder: "text"
        }
      },
      {
        id: "inline-code",
        glyph: "\u2039\u203A",
        labelKey: "button.inlineCode",
        titleKey: "button.inlineCode.title",
        icon: "codeInline.png",
        group: "format",
        menu: null,
        type: "wrap",
        syntax: ["phrase/code"],
        enabled: true,
        insert: {
          before: "`",
          after: "`",
          placeholder: "code"
        }
      },
      {
        id: "inline-quote",
        glyph: "\u275D",
        labelKey: "button.inlineQuote",
        titleKey: "button.inlineQuote.title",
        icon: null,
        group: "format",
        menu: "more-format",
        type: "wrap",
        syntax: ["phrase/quote"],
        enabled: true,
        insert: {
          before: ">>",
          after: "<<",
          placeholder: "quotation"
        }
      },
      {
        id: "acronym",
        glyph: "ABC",
        labelKey: "button.acronym",
        titleKey: "button.acronym.title",
        icon: "acronym.png",
        group: "format",
        menu: "more-format",
        type: "dialog",
        syntax: ["phrase/acronym"],
        enabled: true,
        insert: {
          template: "{text}(({title}))"
        },
        dialog: {
          id: "acronym",
          fields: [
            { name: "text", type: "text", required: true },
            { name: "title", type: "text", required: true }
          ]
        }
      },
      {
        id: "span",
        glyph: "\u25AD",
        labelKey: "button.span",
        titleKey: "button.span.title",
        icon: null,
        group: "format",
        menu: "more-format",
        type: "dialog",
        syntax: ["phrase/span"],
        enabled: false,
        insert: {
          template: '"{text} .{style}"'
        },
        dialog: {
          id: "span",
          fields: [
            { name: "text", type: "text", required: true },
            { name: "style", type: "text", required: true }
          ]
        }
      },
      {
        id: "notexy",
        glyph: null,
        labelKey: "button.notexy",
        titleKey: "button.notexy.title",
        icon: null,
        group: "format",
        menu: "more-format",
        type: "wrap",
        syntax: ["phrase/notexy"],
        enabled: true,
        insert: {
          before: "''",
          after: "''",
          placeholder: "text"
        }
      },
      {
        id: "link",
        glyph: "\u2192",
        labelKey: "button.link",
        titleKey: "button.link.title",
        icon: "link.png",
        group: "links",
        menu: null,
        type: "dialog",
        syntax: ["phrase/link"],
        enabled: true,
        insert: {
          template: '"{text}":{url}'
        },
        dialog: {
          id: "link",
          fields: [
            { name: "text", type: "text", required: true },
            { name: "url", type: "url", required: true }
          ]
        }
      },
      {
        id: "quicklink",
        glyph: "\xBB",
        labelKey: "button.quicklink",
        titleKey: "button.quicklink.title",
        icon: null,
        group: "links",
        menu: "more-links",
        type: "dialog",
        syntax: ["phrase/quicklink"],
        enabled: false,
        insert: {
          template: "{text}:{url}"
        },
        dialog: {
          id: "quicklink",
          fields: [
            { name: "text", type: "text", required: true },
            { name: "url", type: "url", required: true }
          ]
        }
      },
      {
        id: "wikilink",
        glyph: null,
        labelKey: "button.wikilink",
        titleKey: "button.wikilink.title",
        icon: null,
        group: "links",
        menu: "more-links",
        type: "dialog",
        syntax: ["phrase/wikilink"],
        enabled: false,
        insert: {
          template: "[{text} | {url}]"
        },
        dialog: {
          id: "wikilink",
          fields: [
            { name: "text", type: "text", required: true },
            { name: "url", type: "url", required: true }
          ]
        }
      },
      {
        id: "markdown-link",
        glyph: "[]",
        labelKey: "button.markdownLink",
        titleKey: "button.markdownLink.title",
        icon: null,
        group: "links",
        menu: "more-links",
        type: "dialog",
        syntax: ["phrase/markdown"],
        enabled: false,
        insert: {
          template: "[{text}]({url})"
        },
        dialog: {
          id: "markdown-link",
          fields: [
            { name: "text", type: "text", required: true },
            { name: "url", type: "url", required: true }
          ]
        }
      },
      {
        id: "reference-link",
        glyph: null,
        labelKey: "button.referenceLink",
        titleKey: "button.referenceLink.title",
        icon: null,
        group: "links",
        menu: "more-links",
        type: "dialog",
        syntax: ["link/reference"],
        enabled: false,
        insert: {
          template: '"{text}":[{reference}]'
        },
        dialog: {
          id: "reference-link",
          fields: [
            { name: "text", type: "text", required: true },
            { name: "reference", type: "text", required: true }
          ]
        }
      },
      {
        id: "heading-underlined",
        glyph: "H",
        labelKey: "button.headingUnderlined",
        titleKey: "button.headingUnderlined.title",
        icon: "heading.png",
        group: "block",
        menu: "headings",
        type: "dialog",
        syntax: ["heading/underlined"],
        enabled: true,
        insert: {
          template: "{text}\n{underline}"
        },
        dialog: {
          id: "heading-underlined",
          fields: [
            { name: "text", type: "text", required: true },
            {
              name: "level",
              type: "select",
              required: true,
              options: [
                { value: "=", labelKey: "heading.level.1" },
                { value: "-", labelKey: "heading.level.2" },
                { value: "#", labelKey: "heading.level.3" }
              ]
            }
          ]
        }
      },
      {
        id: "heading-surrounded",
        glyph: "#H",
        labelKey: "button.headingSurrounded",
        titleKey: "button.headingSurrounded.title",
        icon: "heading.png",
        group: "block",
        menu: "headings",
        type: "dialog",
        syntax: ["heading/surrounded"],
        enabled: true,
        insert: {
          template: "{marks} {text}"
        },
        dialog: {
          id: "heading-surrounded",
          fields: [
            { name: "text", type: "text", required: true },
            {
              name: "level",
              type: "select",
              required: true,
              options: [
                { value: "====", labelKey: "heading.level.1" },
                { value: "===", labelKey: "heading.level.2" },
                { value: "==", labelKey: "heading.level.3" }
              ]
            }
          ]
        }
      },
      {
        id: "list-bullet",
        glyph: "\u2022",
        labelKey: "button.listBullet",
        titleKey: "button.listBullet.title",
        icon: "list.png",
        group: "block",
        menu: "lists",
        type: "wrap",
        syntax: ["list"],
        enabled: true,
        insert: {
          before: "- ",
          after: "",
          placeholder: "item"
        }
      },
      {
        id: "list-decimal",
        glyph: "1.",
        labelKey: "button.listDecimal",
        titleKey: "button.listDecimal.title",
        icon: "listNumber.png",
        group: "block",
        menu: "lists",
        type: "wrap",
        syntax: ["list/decimal"],
        enabled: true,
        insert: {
          before: "1. ",
          after: "",
          placeholder: "item"
        }
      },
      {
        id: "list-roman",
        glyph: "I.",
        labelKey: "button.listRoman",
        titleKey: "button.listRoman.title",
        icon: null,
        group: "block",
        menu: "lists",
        type: "wrap",
        syntax: ["list/roman"],
        enabled: false,
        insert: {
          before: "I. ",
          after: "",
          placeholder: "item"
        }
      },
      {
        id: "list-alpha",
        glyph: "a)",
        labelKey: "button.listAlpha",
        titleKey: "button.listAlpha.title",
        icon: null,
        group: "block",
        menu: "lists",
        type: "wrap",
        syntax: ["list/alpha"],
        enabled: false,
        insert: {
          before: "a) ",
          after: "",
          placeholder: "item"
        }
      },
      {
        id: "list-definition",
        glyph: "\u2261",
        labelKey: "button.listDefinition",
        titleKey: "button.listDefinition.title",
        icon: null,
        group: "block",
        menu: "lists",
        type: "wrap",
        syntax: ["list/definition"],
        enabled: false,
        insert: {
          before: "term:\n  - ",
          after: "",
          placeholder: "definition"
        }
      },
      {
        id: "table",
        glyph: "\u25A6",
        labelKey: "button.table",
        titleKey: "button.table.title",
        icon: "table.png",
        group: "block",
        menu: null,
        type: "dialog",
        syntax: ["table"],
        enabled: true,
        insert: {
          template: "{rows}"
        },
        dialog: {
          id: "table",
          fields: [
            { name: "rows", type: "number", required: true, min: 1 },
            { name: "cols", type: "number", required: true, min: 1 },
            { name: "header", type: "checkbox", required: false }
          ]
        }
      },
      {
        id: "blockquote",
        glyph: "\u275E",
        labelKey: "button.blockquote",
        titleKey: "button.blockquote.title",
        icon: "quote.png",
        group: "block",
        menu: null,
        type: "wrap",
        syntax: ["blockquote"],
        enabled: true,
        insert: {
          before: "> ",
          after: "",
          placeholder: "text"
        }
      },
      {
        id: "horizline",
        glyph: "\u2014",
        labelKey: "button.horizline",
        titleKey: "button.horizline.title",
        icon: "hr.png",
        group: "block",
        menu: null,
        type: "insert",
        syntax: ["horizline"],
        enabled: true,
        insert: {
          before: "\n---\n",
          after: ""
        }
      },
      {
        id: "block-code",
        glyph: "{}",
        labelKey: "button.blockCode",
        titleKey: "button.blockCode.title",
        icon: "code.png",
        group: "block",
        menu: null,
        type: "dialog",
        syntax: ["block/code"],
        enabled: true,
        insert: {
          template: "/--code {lang}\n{content}\n\\--"
        },
        dialog: {
          id: "block-code",
          fields: [
            { name: "lang", type: "text", required: false },
            { name: "content", type: "textarea", required: true }
          ]
        }
      },
      {
        id: "fenced-code",
        glyph: "```",
        labelKey: "button.fencedCode",
        titleKey: "button.fencedCode.title",
        icon: null,
        group: "block",
        menu: null,
        type: "dialog",
        syntax: ["fenced-code"],
        enabled: false,
        insert: {
          template: "```{lang}\n{content}\n```"
        },
        dialog: {
          id: "fenced-code",
          fields: [
            { name: "lang", type: "text", required: false },
            { name: "content", type: "textarea", required: true }
          ]
        }
      },
      {
        id: "block-div",
        glyph: "\u25A1",
        labelKey: "button.blockDiv",
        titleKey: "button.blockDiv.title",
        icon: null,
        group: "block",
        menu: null,
        type: "dialog",
        syntax: ["block/div"],
        enabled: false,
        insert: {
          template: "/--div{modifier}\n{content}\n\\--"
        },
        dialog: {
          id: "block-div",
          fields: [
            { name: "modifier", type: "text", required: false },
            { name: "content", type: "textarea", required: true }
          ]
        }
      },
      {
        id: "block-html",
        glyph: null,
        labelKey: "button.blockHtml",
        titleKey: "button.blockHtml.title",
        icon: null,
        group: "block",
        menu: null,
        type: "dialog",
        syntax: ["block/html"],
        enabled: false,
        insert: {
          template: "/--html\n{content}\n\\--"
        },
        dialog: {
          id: "block-html",
          fields: [
            { name: "content", type: "textarea", required: true }
          ]
        }
      },
      {
        id: "block-text",
        glyph: null,
        labelKey: "button.blockText",
        titleKey: "button.blockText.title",
        icon: null,
        group: "block",
        menu: null,
        type: "dialog",
        syntax: ["block/text"],
        enabled: false,
        insert: {
          template: "/--text\n{content}\n\\--"
        },
        dialog: {
          id: "block-text",
          fields: [
            { name: "content", type: "textarea", required: true }
          ]
        }
      },
      {
        id: "block-comment",
        glyph: null,
        labelKey: "button.blockComment",
        titleKey: "button.blockComment.title",
        icon: null,
        group: "block",
        menu: null,
        type: "dialog",
        syntax: ["block/comment"],
        enabled: false,
        insert: {
          template: "/--comment\n{content}\n\\--"
        },
        dialog: {
          id: "block-comment",
          fields: [
            { name: "content", type: "textarea", required: true }
          ]
        }
      },
      {
        id: "image",
        glyph: "\u25A3",
        labelKey: "button.image",
        titleKey: "button.image.title",
        icon: "image.png",
        group: "media",
        menu: null,
        type: "dialog",
        syntax: ["image"],
        enabled: true,
        insert: {
          template: "[* {url}{align} *]"
        },
        dialog: {
          id: "image",
          fields: [
            { name: "url", type: "url", required: true },
            { name: "alt", type: "text", required: false },
            {
              name: "align",
              type: "select",
              required: false,
              options: [
                { value: "", labelKey: "image.align.none" },
                { value: " <", labelKey: "image.align.left" },
                { value: " >", labelKey: "image.align.right" }
              ]
            }
          ]
        }
      },
      {
        id: "image-reference",
        glyph: null,
        labelKey: "button.imageReference",
        titleKey: "button.imageReference.title",
        icon: null,
        group: "media",
        menu: null,
        type: "dialog",
        syntax: ["image/definition"],
        enabled: false,
        insert: {
          template: "[* {reference} *]\n\n[* {reference} *]: {url}"
        },
        dialog: {
          id: "image-reference",
          fields: [
            { name: "reference", type: "text", required: true },
            { name: "url", type: "url", required: true }
          ]
        }
      }
    ],
    groups: [
      { id: "format", labelKey: "group.format" },
      { id: "links", labelKey: "group.links" },
      { id: "block", labelKey: "group.block" },
      { id: "media", labelKey: "group.media" }
    ],
    menus: [
      { id: "more-format", labelKey: "menu.moreFormat" },
      { id: "more-links", labelKey: "menu.moreLinks" },
      { id: "headings", labelKey: "menu.headings" },
      { id: "lists", labelKey: "menu.lists" }
    ]
  };

  // Texyla/config/translations.json
  var translations_default = {
    cs: {
      "button.bold": "Tu\u010Dn\u011B",
      "button.bold.title": "Tu\u010Dn\xE9 p\xEDsmo (**text**)",
      "button.italic": "Kurz\xEDva",
      "button.italic.title": "Kurz\xEDva (//text//)",
      "button.boldItalic": "Tu\u010Dn\xE1 kurz\xEDva",
      "button.boldItalic.title": "Tu\u010Dn\xE1 kurz\xEDva (***text***)",
      "button.inserted": "Vlo\u017Een\xFD text",
      "button.inserted.title": "Vlo\u017Een\xFD text (++text++)",
      "button.deleted": "Smazan\xFD text",
      "button.deleted.title": "Smazan\xFD text (--text--)",
      "button.superscript": "Horn\xED index",
      "button.superscript.title": "Horn\xED index (x^^2^^)",
      "button.subscript": "Doln\xED index",
      "button.subscript.title": "Doln\xED index (H__2__O)",
      "button.inlineCode": "Inline k\xF3d",
      "button.inlineCode.title": "Inline k\xF3d (`k\xF3d`)",
      "button.inlineQuote": "Citace v textu",
      "button.inlineQuote.title": "Citace v textu (>>text<<)",
      "button.acronym": "Zkratka",
      "button.acronym.title": 'Zkratka s vysv\u011Btlen\xEDm ("et al."((a dal\u0161\xED)))',
      "button.span": "Stylovan\xFD text",
      "button.span.title": "Text s vlastn\xEDm stylem",
      "button.notexy": "Vypnout form\xE1tov\xE1n\xED",
      "button.notexy.title": "Vypne Texy pro dan\xFD text (''text'')",
      "button.link": "Odkaz",
      "button.link.title": 'Odkaz ("text":URL)',
      "button.quicklink": "Jednoduch\xFD odkaz",
      "button.quicklink.title": "Jednoslovn\xFD odkaz",
      "button.wikilink": "Wiki odkaz",
      "button.wikilink.title": "Odkaz ve stylu MediaWiki ([text | URL])",
      "button.markdownLink": "Markdown odkaz",
      "button.markdownLink.title": "Odkaz ve stylu Markdownu ([text](URL))",
      "button.referenceLink": "Referen\u010Dn\xED odkaz",
      "button.referenceLink.title": "Odkaz na referenci",
      "button.headingUnderlined": "Podtr\u017Een\xFD nadpis",
      "button.headingUnderlined.title": "Nadpis podtr\u017Een\xFD (H1 ===)",
      "button.headingSurrounded": "Ohrani\u010Den\xFD nadpis",
      "button.headingSurrounded.title": "Nadpis ohrani\u010Den\xFD (==== H1)",
      "button.listBullet": "Odr\xE1\u017Ekov\xFD seznam",
      "button.listBullet.title": "Odr\xE1\u017Ekov\xFD seznam (- polo\u017Eka)",
      "button.listDecimal": "\u010C\xEDslovan\xFD seznam",
      "button.listDecimal.title": "\u010C\xEDslovan\xFD seznam (1. polo\u017Eka)",
      "button.listRoman": "\u0158\xEDmsk\xFD seznam",
      "button.listRoman.title": "Seznam s \u0159\xEDmsk\xFDmi \u010D\xEDslicemi (I. polo\u017Eka)",
      "button.listAlpha": "Abecedn\xED seznam",
      "button.listAlpha.title": "Seznam s p\xEDsmeny (a) polo\u017Eka)",
      "button.listDefinition": "Defini\u010Dn\xED seznam",
      "button.listDefinition.title": "Seznam definic (term\xEDn: - definice)",
      "button.table": "Tabulka",
      "button.table.title": "Vlo\u017Eit tabulku",
      "button.blockquote": "Citace",
      "button.blockquote.title": "Blokov\xE1 citace (> text)",
      "button.horizline": "Horizont\xE1ln\xED \u010D\xE1ra",
      "button.horizline.title": "Vodorovn\xE1 \u010D\xE1ra (---)",
      "button.blockCode": "Blok k\xF3du",
      "button.blockCode.title": "Blok k\xF3du (/--code jazyk \u2026 \\--)",
      "button.fencedCode": "Markdown blok k\xF3du",
      "button.fencedCode.title": "Blok k\xF3du ve stylu Markdownu (```jazyk \u2026 ```)",
      "button.blockDiv": "Div blok",
      "button.blockDiv.title": "Obecn\xFD blok (/--div \u2026 \\--)",
      "button.blockHtml": "HTML blok",
      "button.blockHtml.title": "Blok s p\u0159\xEDm\xFDm HTML (/--html \u2026 \\--)",
      "button.blockText": "Textov\xFD blok",
      "button.blockText.title": "Blok s neform\xE1tovan\xFDm textem (/--text \u2026 \\--)",
      "button.blockComment": "Koment\xE1\u0159",
      "button.blockComment.title": "Blok, kter\xFD se ve v\xFDstupu neobjev\xED (/--comment \u2026 \\--)",
      "button.image": "Obr\xE1zek",
      "button.image.title": "Vlo\u017Eit obr\xE1zek ([* soubor.jpg *])",
      "button.imageReference": "Referen\u010Dn\xED obr\xE1zek",
      "button.imageReference.title": "Obr\xE1zek p\u0159es referenci",
      "group.format": "Form\xE1tov\xE1n\xED",
      "group.links": "Odkazy",
      "group.block": "Bloky",
      "group.media": "M\xE9dia",
      "menu.moreFormat": "Dal\u0161\xED form\xE1tov\xE1n\xED",
      "menu.moreLinks": "Dal\u0161\xED odkazy",
      "menu.headings": "Nadpisy",
      "menu.lists": "Seznamy",
      "heading.level.1": "\xDArove\u0148 1 (H1)",
      "heading.level.2": "\xDArove\u0148 2 (H2)",
      "heading.level.3": "\xDArove\u0148 3 (H3)",
      "image.align.none": "Bez obt\xE9k\xE1n\xED",
      "image.align.left": "Obt\xE9kat vlevo",
      "image.align.right": "Obt\xE9kat vpravo",
      "preview.show": "N\xE1hled",
      "preview.hide": "Editovat",
      "preview.loading": "Na\u010D\xEDt\xE1m\u2026",
      "preview.empty": "\u017D\xE1dn\xFD obsah",
      "preview.error": "Chyba n\xE1hledu",
      "preview.missingEndpoint": "Chyb\xED atribut data-endpoint.",
      "preview.unknownError": "Nezn\xE1m\xE1 chyba."
    }
  };

  // Texyla/Js/button-registry.ts
  var cachedButtons = null;
  var cachedGroups = null;
  function getButtons() {
    if (cachedButtons !== null) return cachedButtons;
    cachedButtons = validateButtons(button_map_default.buttons);
    return cachedButtons;
  }
  function getGroups() {
    if (cachedGroups !== null) return cachedGroups;
    cachedGroups = validateGroups(button_map_default.groups);
    return cachedGroups;
  }
  function getTranslations(locale) {
    const all = translations_default;
    return all[locale] ?? {};
  }
  function getAvailableButtons(allowedSyntax, enabledOnly = true) {
    return getButtons().filter((btn) => {
      if (enabledOnly && !btn.enabled) return false;
      if (btn.syntax) {
        return btn.syntax.every((s) => allowedSyntax.includes(s));
      }
      if (btn.syntaxAny) {
        return btn.syntaxAny.some((s) => allowedSyntax.includes(s));
      }
      return true;
    });
  }
  function validateButtons(value) {
    if (!Array.isArray(value)) {
      throw new Error("Texyla: button-map.json: buttons mus\xED b\xFDt pole.");
    }
    const result = [];
    for (let i = 0; i < value.length; i++) {
      const item = value[i];
      if (!isObject(item)) {
        throw new Error(`Texyla: button-map.json: buttons[${i}] mus\xED b\xFDt objekt.`);
      }
      if (typeof item.id !== "string") {
        throw new Error(`Texyla: button-map.json: buttons[${i}].id mus\xED b\xFDt \u0159et\u011Bzec.`);
      }
      if (typeof item.labelKey !== "string") {
        throw new Error(`Texyla: button-map.json: buttons[${i}].labelKey mus\xED b\xFDt \u0159et\u011Bzec.`);
      }
      if (typeof item.titleKey !== "string") {
        throw new Error(`Texyla: button-map.json: buttons[${i}].titleKey mus\xED b\xFDt \u0159et\u011Bzec.`);
      }
      if (typeof item.enabled !== "boolean") {
        throw new Error(`Texyla: button-map.json: buttons[${i}].enabled mus\xED b\xFDt boolean.`);
      }
      if (item.type !== "wrap" && item.type !== "insert" && item.type !== "dialog") {
        throw new Error(`Texyla: button-map.json: buttons[${i}].type m\xE1 neplatnou hodnotu.`);
      }
      if (item.glyph !== void 0 && item.glyph !== null && typeof item.glyph !== "string") {
        throw new Error(`Texyla: button-map.json: buttons[${i}].glyph mus\xED b\xFDt \u0159et\u011Bzec nebo null.`);
      }
      result.push(item);
    }
    return result;
  }
  function validateGroups(value) {
    if (!Array.isArray(value)) {
      throw new Error("Texyla: button-map.json: groups mus\xED b\xFDt pole.");
    }
    const result = [];
    for (let i = 0; i < value.length; i++) {
      const item = value[i];
      if (!isObject(item)) {
        throw new Error(`Texyla: button-map.json: groups[${i}] mus\xED b\xFDt objekt.`);
      }
      if (typeof item.id !== "string" || typeof item.labelKey !== "string") {
        throw new Error(`Texyla: button-map.json: groups[${i}] mus\xED m\xEDt id a labelKey.`);
      }
      result.push(item);
    }
    return result;
  }
  function isObject(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value);
  }

  // Texyla/Js/selection.ts
  function wrapSelection(textarea, before, after, placeholder) {
    const start = textarea.selectionStart ?? 0;
    const end = textarea.selectionEnd ?? 0;
    const selected = textarea.value.substring(start, end);
    if (selected.length === 0) {
      const inserted = before + placeholder + after;
      textarea.value = textarea.value.substring(0, start) + inserted + textarea.value.substring(end);
      const placeholderStart = start + before.length;
      const placeholderEnd = placeholderStart + placeholder.length;
      textarea.selectionStart = placeholderStart;
      textarea.selectionEnd = placeholderEnd;
      textarea.focus();
      return;
    }
    const wrapped = before + selected + after;
    textarea.value = textarea.value.substring(0, start) + wrapped + textarea.value.substring(end);
    textarea.selectionStart = start + before.length;
    textarea.selectionEnd = start + before.length + selected.length;
    textarea.focus();
  }
  function insertAtCursor(textarea, text, cursorOffset) {
    const start = textarea.selectionStart ?? 0;
    const end = textarea.selectionEnd ?? 0;
    textarea.value = textarea.value.substring(0, start) + text + textarea.value.substring(end);
    const newPos = cursorOffset !== void 0 ? start + cursorOffset : start + text.length;
    textarea.selectionStart = newPos;
    textarea.selectionEnd = newPos;
    textarea.focus();
  }

  // Texyla/Js/actions.ts
  function executeAction(context) {
    const { textarea, button } = context;
    switch (button.type) {
      case "wrap":
        executeWrap(textarea, button);
        break;
      case "insert":
        executeInsert(textarea, button);
        break;
      case "dialog":
        throw new Error(
          `Texyla: dialog "${button.id}" zat\xEDm nen\xED implementov\xE1n.`
        );
      default:
        throw new Error(
          `Texyla: nezn\xE1m\xFD typ akce "${button.type}".`
        );
    }
  }
  function executeWrap(textarea, button) {
    const insert = button.insert;
    if (typeof insert?.before !== "string" || typeof insert?.after !== "string") {
      throw new Error(
        `Texyla: tla\u010D\xEDtko "${button.id}" nem\xE1 definov\xE1no before/after.`
      );
    }
    wrapSelection(
      textarea,
      insert.before,
      insert.after,
      insert.placeholder ?? ""
    );
  }
  function executeInsert(textarea, button) {
    const insert = button.insert;
    if (typeof insert?.before !== "string") {
      throw new Error(
        `Texyla: tla\u010D\xEDtko "${button.id}" nem\xE1 definov\xE1no before.`
      );
    }
    insertAtCursor(textarea, insert.before);
  }

  // Texyla/Js/toolbar.ts
  function buildToolbar(container, config, textarea, iconUrl2, onError) {
    const toolbar = document.createElement("div");
    toolbar.className = "texyla-toolbar";
    toolbar.setAttribute("role", "toolbar");
    const translations = getTranslations(config.config.locale);
    const groups = getGroups();
    const buttons = getAvailableButtons(config.allowedSyntax);
    const buttonsByGroup = /* @__PURE__ */ new Map();
    for (const button of buttons) {
      const list = buttonsByGroup.get(button.group) ?? [];
      list.push(button);
      buttonsByGroup.set(button.group, list);
    }
    let firstGroup = true;
    for (const group of groups) {
      const groupButtons = buttonsByGroup.get(group.id);
      if (groupButtons === void 0 || groupButtons.length === 0) {
        continue;
      }
      if (!firstGroup) {
        toolbar.appendChild(buildSeparator());
      }
      firstGroup = false;
      for (const button of groupButtons) {
        toolbar.appendChild(
          buildButton(button, textarea, translations, iconUrl2, onError)
        );
      }
    }
    container.appendChild(toolbar);
    return toolbar;
  }
  function buildSeparator() {
    const separator = document.createElement("span");
    separator.className = "texyla-toolbar__separator";
    separator.setAttribute("aria-hidden", "true");
    return separator;
  }
  function buildButton(button, textarea, translations, iconUrl2, onError) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "texyla-toolbar__btn";
    btn.dataset.buttonId = button.id;
    const label = translations[button.labelKey] ?? button.id;
    const title = translations[button.titleKey] ?? label;
    btn.title = title;
    btn.setAttribute("aria-label", title);
    const hasIcon = typeof button.icon === "string" && button.icon !== "";
    const glyph = typeof button.glyph === "string" && button.glyph !== "" ? button.glyph : null;
    if (typeof button.icon === "string" && button.icon !== "") {
      const img = document.createElement("img");
      img.src = iconUrl2(button.icon);
      img.alt = "";
      img.className = "texyla-toolbar__icon";
      img.addEventListener("error", () => {
        btn.dataset.noIcon = "1";
      });
      btn.appendChild(img);
    }
    if (glyph !== null) {
      const span = document.createElement("span");
      span.className = "texyla-toolbar__glyph";
      if ([...glyph].length > 1) {
        span.classList.add("texyla-toolbar__glyph--wide");
      }
      span.setAttribute("aria-hidden", "true");
      span.textContent = glyph;
      btn.appendChild(span);
    }
    if (!hasIcon && glyph === null) {
      btn.classList.add("texyla-toolbar__btn--text");
      btn.textContent = label;
    }
    btn.addEventListener("click", (event) => {
      event.preventDefault();
      try {
        executeAction({ textarea, button });
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        onError("ACTION_ERROR", message);
      }
    });
    return btn;
  }

  // Texyla/Js/preview.ts
  var PreviewView = class {
    constructor(strings) {
      this.visible = false;
      this.busy = false;
      this.strings = strings;
      this.button = document.createElement("button");
      this.button.type = "button";
      this.button.className = "texyla-preview-btn";
      this.button.textContent = strings.show;
      this.panel = document.createElement("div");
      this.panel.className = "texyla-preview";
      this.panel.hidden = true;
    }
    isVisible() {
      return this.visible;
    }
    setVisible(visible) {
      this.visible = visible;
      this.panel.hidden = !visible;
      this.updateButton();
    }
    /** Zobrazí stav načítání a zamkne tlačítko. */
    setLoading() {
      this.clear();
      this.panel.appendChild(this.paragraph(this.strings.loading, "texyla-empty"));
      this.busy = true;
      this.updateButton();
    }
    /**
     * Vykreslí HTML náhledu.
     *
     * HTML pochází z PHP endpointu, který ho vygeneroval přes Texy
     * s HTML politikou předanou hostitelskou aplikací. Vkládá se proto
     * jako důvěryhodný obsah – nikdy ne surový vstup od uživatele.
     */
    render(html) {
      this.clear();
      if (html.trim() === "") {
        this.panel.appendChild(this.paragraph(this.strings.empty, "texyla-empty"));
      } else {
        const rendered = document.createElement("div");
        rendered.className = "texyla-preview-rendered";
        rendered.innerHTML = html;
        this.panel.appendChild(rendered);
      }
      this.busy = false;
      this.updateButton();
    }
    /** Zobrazí chybu náhledu. Obsah textarea zůstává nedotčen. */
    setError(title, message) {
      this.clear();
      const error = document.createElement("div");
      error.className = "texyla-error";
      const heading = document.createElement("p");
      heading.textContent = title;
      const detail = document.createElement("small");
      detail.textContent = message;
      error.appendChild(heading);
      error.appendChild(detail);
      this.panel.appendChild(error);
      this.busy = false;
      this.updateButton();
    }
    /** Odstraní obsah panelu. */
    clear() {
      this.panel.replaceChildren();
    }
    paragraph(text, className) {
      const element = document.createElement("p");
      element.className = className;
      element.textContent = text;
      return element;
    }
    updateButton() {
      this.button.disabled = this.busy;
      this.button.textContent = this.busy ? this.strings.loading : this.visible ? this.strings.hide : this.strings.show;
    }
  };

  // Texyla/Js/theme.ts
  var DEFAULT_THEME = "default";
  var DEFAULT_ASSETS_BASE = "texyla";
  var THEME_NAME_PATTERN = /^[a-z0-9][a-z0-9_-]*$/i;
  function normalizeThemeName(theme) {
    if (theme === null || !THEME_NAME_PATTERN.test(theme)) {
      return DEFAULT_THEME;
    }
    return theme;
  }
  function normalizeAssetsBase(base) {
    const value = (base ?? "").trim();
    if (value === "") {
      return DEFAULT_ASSETS_BASE;
    }
    return value.replace(/\/+$/, "");
  }
  function themeStylesheetHref(assetsBase, theme, version = null) {
    return withVersion(`${assetsBase}/themes/${theme}/theme.css`, version);
  }
  function iconUrl(assetsBase, theme, icon, version = null) {
    return withVersion(`${assetsBase}/themes/${theme}/icons/${icon}`, version);
  }
  function withVersion(url, version) {
    if (version === null || version === "") {
      return url;
    }
    return `${url}?v=${encodeURIComponent(version)}`;
  }
  function wrapperClassName(theme) {
    return `texyla-wrap texyla-theme-${theme}`;
  }
  function ensureThemeStylesheet(assetsBase, theme, version = null) {
    const href = themeStylesheetHref(assetsBase, theme, version);
    const target = absoluteUrl(href);
    const links = Array.from(
      document.querySelectorAll('link[rel="stylesheet"]')
    );
    for (const link2 of links) {
      if (absoluteUrl(link2.getAttribute("href") ?? "") === target) {
        return;
      }
    }
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    link.dataset.texylaTheme = theme;
    const head = document.head ?? document.documentElement;
    head.appendChild(link);
  }
  function absoluteUrl(href) {
    try {
      return new URL(href, document.baseURI).href;
    } catch {
      return href;
    }
  }

  // Texyla/Js/instance.ts
  var Instance = class {
    constructor(textarea, config, options, onDestroyed) {
      this.errors = [];
      this.abortController = null;
      this.requestCounter = 0;
      /** Vytvořený wrapper (obsahuje toolbar, textarea a náhled). */
      this.wrapper = null;
      /** Vytvořený toolbar. */
      this.toolbar = null;
      /** Vytvořený náhled. */
      this.preview = null;
      /** Přidal Texyla textaree marker data-texyla? (kvůli úklidu) */
      this.addedTexylaMarker = false;
      this.textarea = textarea;
      this.config = config;
      this.options = options;
      this.lifecycle = new Lifecycle();
      this.onDestroyed = onDestroyed;
      this.endpoint = textarea.getAttribute("data-endpoint");
      this.theme = normalizeThemeName(textarea.getAttribute("data-theme"));
      this.assetsBase = normalizeAssetsBase(
        textarea.getAttribute("data-assets-base")
      );
      this.assetsVersion = textarea.getAttribute("data-assets-version");
    }
    init() {
      this.lifecycle.transitionTo("initializing");
      try {
        for (const warning of this.config.warnings) {
          this.addError(
            warning.code,
            warning.message,
            "warning",
            "config",
            warning.syntax
          );
        }
        if (!this.hasEndpoint()) {
          this.addError(
            "MISSING_ENDPOINT",
            "Chyb\xED atribut data-endpoint. N\xE1hled nebude fungovat.",
            "warning",
            "instance"
          );
        }
        this.buildDom();
        this.lifecycle.transitionTo("ready");
      } catch (err) {
        this.cleanupAfterFailedInit();
        this.lifecycle.transitionTo("failed");
        throw err;
      }
    }
    destroy() {
      if (this.lifecycle.is("destroyed") || this.lifecycle.is("destroying")) {
        return;
      }
      this.lifecycle.transitionTo("destroying");
      let cleanupError = void 0;
      try {
        this.abortController?.abort();
        this.abortController = null;
        this.destroyDom();
      } catch (err) {
        cleanupError = err;
      }
      this.lifecycle.transitionTo("destroyed");
      this.onDestroyed?.(this);
      if (cleanupError !== void 0) {
        throw cleanupError;
      }
    }
    cleanupAfterFailedInit() {
      this.abortController?.abort();
      this.abortController = null;
      this.destroyDom();
    }
    // ── DOM ──────────────────────────────────────────────────────
    buildDom() {
      const wrapper = document.createElement("div");
      wrapper.className = wrapperClassName(this.theme);
      const parent = this.textarea.parentNode;
      if (parent === null) {
        throw new Error(
          "Texyla: textarea nem\xE1 rodi\u010Dovsk\xFD element, nelze vytvo\u0159it editor."
        );
      }
      parent.insertBefore(wrapper, this.textarea);
      this.wrapper = wrapper;
      wrapper.appendChild(this.textarea);
      this.ensureTexylaMarker();
      const toolbar = buildToolbar(
        wrapper,
        this.config,
        this.textarea,
        (icon) => iconUrl(this.assetsBase, this.theme, icon, this.assetsVersion),
        (code, message) => {
          this.addError(code, message, "error", "instance");
        }
      );
      wrapper.insertBefore(toolbar, this.textarea);
      this.toolbar = toolbar;
      const preview = new PreviewView(this.previewStrings());
      preview.button.addEventListener("click", () => {
        this.togglePreview();
      });
      wrapper.appendChild(preview.button);
      wrapper.appendChild(preview.panel);
      this.preview = preview;
      ensureThemeStylesheet(this.assetsBase, this.theme, this.assetsVersion);
    }
    destroyDom() {
      if (this.addedTexylaMarker) {
        this.textarea.removeAttribute("data-texyla");
        this.addedTexylaMarker = false;
      }
      this.preview = null;
      if (this.toolbar !== null) {
        this.toolbar.remove();
        this.toolbar = null;
      }
      if (this.wrapper !== null) {
        const wrapper = this.wrapper;
        if (wrapper.contains(this.textarea)) {
          if (wrapper.parentNode !== null) {
            wrapper.parentNode.insertBefore(this.textarea, wrapper);
          } else {
            wrapper.removeChild(this.textarea);
          }
        }
        wrapper.remove();
        this.wrapper = null;
      }
    }
    /**
     * CSS témat cílí na `textarea[data-texyla]`. PHP atribut posílá,
     * ale instance ho musí mít i při ruční inicializaci.
     */
    ensureTexylaMarker() {
      if (this.textarea.hasAttribute("data-texyla")) {
        return;
      }
      this.textarea.setAttribute("data-texyla", "1");
      this.addedTexylaMarker = true;
    }
    // ── Veřejné API instance ──────────────────────────────────────
    getValue() {
      return this.textarea.value;
    }
    setValue(text) {
      this.textarea.value = text;
    }
    focus() {
      this.textarea.focus();
    }
    /**
     * Vytvoří nový náhled. Nemění, zda je náhled zobrazený – to dělá
     * tlačítko náhledu. Programová změna obsahu se tak neprojeví
     * přepnutím režimu.
     */
    refreshPreview() {
      this.loadPreview();
    }
    getElement() {
      return this.textarea;
    }
    // ── Náhled ────────────────────────────────────────────────────
    togglePreview() {
      const preview = this.preview;
      if (preview === null) {
        return;
      }
      if (preview.isVisible()) {
        this.setPreviewVisible(false);
        return;
      }
      if (this.hasEndpoint()) {
        this.setPreviewVisible(true);
      } else {
        preview.setVisible(true);
      }
      this.loadPreview();
    }
    setPreviewVisible(visible) {
      const preview = this.preview;
      if (preview === null) {
        return;
      }
      preview.setVisible(visible);
      this.textarea.hidden = visible;
      if (this.toolbar !== null) {
        this.toolbar.hidden = visible;
      }
    }
    loadPreview() {
      const preview = this.preview;
      if (preview === null) {
        return;
      }
      const strings = this.previewStrings();
      const endpoint = this.endpoint;
      if (endpoint === null || endpoint === "") {
        preview.setError(strings.errorTitle, strings.missingEndpoint);
        this.addError(
          "MISSING_ENDPOINT",
          "Chyb\xED atribut data-endpoint. N\xE1hled nelze aktualizovat.",
          "error",
          "instance"
        );
        return;
      }
      this.abortController?.abort();
      this.abortController = new AbortController();
      const requestId = ++this.requestCounter;
      const signal = this.abortController.signal;
      preview.setLoading();
      requestPreview(
        endpoint,
        {
          text: this.textarea.value,
          texyConfig: {
            allowedSyntax: this.config.allowedSyntax,
            config: this.config.config,
            htmlPolicy: this.config.htmlPolicy
          }
        },
        signal
      ).then((data) => {
        if (!this.isCurrentRequest(requestId)) {
          return;
        }
        for (const err of data.messages.error) {
          this.addError(
            err.code,
            err.message,
            "error",
            "endpoint",
            err.syntax
          );
        }
        for (const w of data.messages.warning) {
          this.addError(
            w.code,
            w.message,
            "warning",
            "texy",
            w.syntax
          );
        }
        if (!data.success) {
          preview.setError(
            strings.errorTitle,
            data.messages.error[0]?.message ?? strings.unknownError
          );
          return;
        }
        preview.render(data.html ?? "");
      }).catch((err) => {
        if (!this.isCurrentRequest(requestId)) {
          return;
        }
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        if (err instanceof EndpointClientError) {
          const source = err.code === "ENDPOINT_HTTP_ERROR" || err.code === "ENDPOINT_INVALID_JSON" || err.code === "ENDPOINT_INVALID_CONTRACT" || err.code === "ENDPOINT_NETWORK_ERROR" ? "endpoint" : "instance";
          this.addError(err.code, err.message, "error", source);
          preview.setError(strings.errorTitle, err.message);
          return;
        }
        this.addError(
          "UNKNOWN_ERROR",
          "Nezn\xE1m\xE1 chyba p\u0159i aktualizaci n\xE1hledu.",
          "error",
          "instance"
        );
        preview.setError(strings.errorTitle, strings.unknownError);
      });
    }
    /** Odpovídá požadavek stále aktuální instanci a stavu? */
    isCurrentRequest(requestId) {
      return requestId === this.requestCounter && !this.lifecycle.is("destroying") && !this.lifecycle.is("destroyed");
    }
    hasEndpoint() {
      return this.endpoint !== null && this.endpoint !== "";
    }
    previewStrings() {
      const translations = getTranslations(this.config.config.locale);
      return {
        show: translations["preview.show"] ?? "N\xE1hled",
        hide: translations["preview.hide"] ?? "Editovat",
        loading: translations["preview.loading"] ?? "Na\u010D\xEDt\xE1m\u2026",
        empty: translations["preview.empty"] ?? "\u017D\xE1dn\xFD obsah",
        errorTitle: translations["preview.error"] ?? "Chyba n\xE1hledu",
        missingEndpoint: translations["preview.missingEndpoint"] ?? "Chyb\xED atribut data-endpoint.",
        unknownError: translations["preview.unknownError"] ?? "Nezn\xE1m\xE1 chyba."
      };
    }
    // ── Chyby a varování ──────────────────────────────────────────
    addError(code, message, severity = "error", source = "instance", syntax) {
      const error = {
        code,
        message,
        severity,
        source,
        timestamp: Date.now()
      };
      if (syntax !== void 0) {
        error.syntax = syntax;
      }
      this.errors.push(error);
    }
    getErrors() {
      return Object.freeze([...this.errors]);
    }
    clearErrors() {
      this.errors.length = 0;
    }
  };

  // Texyla/config/valid-syntax-keys.json
  var valid_syntax_keys_default = [
    "blocks",
    "block/default",
    "block/pre",
    "block/code",
    "block/html",
    "block/text",
    "block/texysource",
    "block/comment",
    "block/div",
    "fenced-code",
    "blockquote",
    "figure",
    "heading/underlined",
    "heading/surrounded",
    "horizline",
    "list",
    "list/decimal",
    "list/roman",
    "list/alpha",
    "list/definition",
    "table",
    "image/definition",
    "link/definition",
    "link/reference",
    "phrase/strong",
    "phrase/strong+em",
    "phrase/em",
    "phrase/em-alt",
    "phrase/ins",
    "phrase/del",
    "phrase/sup",
    "phrase/sup-alt",
    "phrase/sub",
    "phrase/sub-alt",
    "phrase/span",
    "phrase/span-alt",
    "phrase/acronym",
    "phrase/acronym-alt",
    "phrase/code",
    "phrase/quote",
    "phrase/notexy",
    "phrase/escaped-asterix",
    "phrase/link",
    "phrase/quicklink",
    "phrase/wikilink",
    "phrase/markdown",
    "link/url",
    "link/email",
    "image",
    "emoticon",
    "html/tag",
    "html/comment",
    "html/entity",
    "script"
  ];

  // Texyla/Js/syntax-registry.ts
  var cached = null;
  function getValidSyntaxKeys() {
    if (cached !== null) {
      return cached;
    }
    if (!Array.isArray(valid_syntax_keys_default)) {
      throw new Error("Texyla: valid-syntax-keys.json mus\xED b\xFDt pole.");
    }
    const result = [];
    for (let i = 0; i < valid_syntax_keys_default.length; i++) {
      const key = valid_syntax_keys_default[i];
      if (typeof key !== "string") {
        throw new Error(`Texyla: valid-syntax-keys.json[${i}] mus\xED b\xFDt \u0159et\u011Bzec.`);
      }
      result.push(key);
    }
    cached = result;
    return result;
  }

  // Texyla/Js/config.ts
  function readConfigFromTextarea(textarea) {
    const raw = textarea.getAttribute("data-texyla-config");
    if (raw === null) {
      throw new Error("Texyla: chyb\xED atribut data-texyla-config.");
    }
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      throw new Error(
        `Texyla: neplatn\xFD JSON v data-texyla-config: ${message}`
      );
    }
    if (!isObject2(parsed)) {
      throw new Error("Texyla: ko\u0159en data-texyla-config mus\xED b\xFDt objekt.");
    }
    assertExactKeys(
      parsed,
      ["allowedSyntax", "warnings", "config", "htmlPolicy"],
      "data-texyla-config"
    );
    const allowedSyntax = parseAllowedSyntax(parsed.allowedSyntax);
    const warnings = parseWarnings(parsed.warnings);
    const config = parseConfig(parsed.config);
    const htmlPolicy = parseHtmlPolicy(parsed.htmlPolicy);
    return {
      allowedSyntax,
      warnings,
      config,
      htmlPolicy
    };
  }
  function parseAllowedSyntax(value) {
    if (!Array.isArray(value)) {
      throw new Error("Texyla: allowedSyntax mus\xED b\xFDt pole \u0159et\u011Bzc\u016F.");
    }
    const validKeys = new Set(getValidSyntaxKeys());
    const seen = /* @__PURE__ */ new Set();
    const result = [];
    for (let i = 0; i < value.length; i++) {
      const item = value[i];
      if (typeof item !== "string" || item.length === 0) {
        throw new Error(
          `Texyla: allowedSyntax[${i}] mus\xED b\xFDt nepr\xE1zdn\xFD \u0159et\u011Bzec.`
        );
      }
      if (!validKeys.has(item)) {
        throw new Error(
          `Texyla: allowedSyntax[${i}] obsahuje nezn\xE1mou syntaxi "${item}".`
        );
      }
      if (seen.has(item)) {
        throw new Error(
          `Texyla: allowedSyntax obsahuje duplicitn\xED syntaxi "${item}".`
        );
      }
      seen.add(item);
      result.push(item);
    }
    return result;
  }
  function parseWarnings(value) {
    if (!Array.isArray(value)) {
      throw new Error("Texyla: warnings mus\xED b\xFDt pole objekt\u016F.");
    }
    const result = [];
    for (let i = 0; i < value.length; i++) {
      const item = value[i];
      if (!isObject2(item)) {
        throw new Error(`Texyla: warnings[${i}] mus\xED b\xFDt objekt.`);
      }
      assertExactKeys(
        item,
        ["code", "message", "syntax"],
        `warnings[${i}]`
      );
      if (item.code !== "unknown-syntax") {
        throw new Error(
          `Texyla: warnings[${i}].code m\xE1 neplatnou hodnotu.`
        );
      }
      if (typeof item.message !== "string" || item.message.length === 0) {
        throw new Error(
          `Texyla: warnings[${i}].message mus\xED b\xFDt nepr\xE1zdn\xFD \u0159et\u011Bzec.`
        );
      }
      if (typeof item.syntax !== "string" || item.syntax.length === 0) {
        throw new Error(
          `Texyla: warnings[${i}].syntax mus\xED b\xFDt nepr\xE1zdn\xFD \u0159et\u011Bzec.`
        );
      }
      result.push({
        code: item.code,
        message: item.message,
        syntax: item.syntax
      });
    }
    return result;
  }
  function parseConfig(value) {
    if (!isObject2(value)) {
      throw new Error("Texyla: config mus\xED b\xFDt objekt.");
    }
    assertExactKeys(
      value,
      [
        "locale",
        "typography",
        "hyphenation",
        "hyphenationWordLimit",
        "headingTop",
        "headingIds",
        "headingIdPrefix",
        "mergeLines"
      ],
      "config"
    );
    if (typeof value.locale !== "string") {
      throw new Error("Texyla: config.locale mus\xED b\xFDt \u0159et\u011Bzec.");
    }
    if (typeof value.typography !== "boolean") {
      throw new Error("Texyla: config.typography mus\xED b\xFDt boolean.");
    }
    if (typeof value.hyphenation !== "boolean") {
      throw new Error("Texyla: config.hyphenation mus\xED b\xFDt boolean.");
    }
    if (!isSafeInteger(value.hyphenationWordLimit)) {
      throw new Error(
        "Texyla: config.hyphenationWordLimit mus\xED b\xFDt bezpe\u010Dn\xE9 cel\xE9 \u010D\xEDslo."
      );
    }
    if (!isSafeInteger(value.headingTop)) {
      throw new Error(
        "Texyla: config.headingTop mus\xED b\xFDt bezpe\u010Dn\xE9 cel\xE9 \u010D\xEDslo."
      );
    }
    if (typeof value.headingIds !== "boolean") {
      throw new Error("Texyla: config.headingIds mus\xED b\xFDt boolean.");
    }
    if (typeof value.headingIdPrefix !== "string") {
      throw new Error("Texyla: config.headingIdPrefix mus\xED b\xFDt \u0159et\u011Bzec.");
    }
    if (typeof value.mergeLines !== "boolean") {
      throw new Error("Texyla: config.mergeLines mus\xED b\xFDt boolean.");
    }
    return {
      locale: value.locale,
      typography: value.typography,
      hyphenation: value.hyphenation,
      hyphenationWordLimit: value.hyphenationWordLimit,
      headingTop: value.headingTop,
      headingIds: value.headingIds,
      headingIdPrefix: value.headingIdPrefix,
      mergeLines: value.mergeLines
    };
  }
  function parseHtmlPolicy(value) {
    if (!isObject2(value)) {
      throw new Error("Texyla: htmlPolicy mus\xED b\xFDt objekt.");
    }
    assertExactKeys(
      value,
      ["allowedTags", "allowedClasses", "allowedStyles"],
      "htmlPolicy"
    );
    const allowedTags = parseAllowedTags(value.allowedTags);
    const allowedClasses = parseStringList(
      value.allowedClasses,
      "htmlPolicy.allowedClasses"
    );
    const allowedStyles = parseStringList(
      value.allowedStyles,
      "htmlPolicy.allowedStyles"
    );
    return {
      allowedTags,
      allowedClasses,
      allowedStyles
    };
  }
  function parseAllowedTags(value) {
    if (typeof value === "boolean") {
      return value;
    }
    if (Array.isArray(value) && value.length === 0) {
      return {};
    }
    if (!isObject2(value)) {
      throw new Error(
        "Texyla: htmlPolicy.allowedTags mus\xED b\xFDt boolean nebo objekt."
      );
    }
    const result = {};
    for (const [tag, attributes] of Object.entries(value)) {
      if (tag.length === 0) {
        throw new Error(
          "Texyla: htmlPolicy.allowedTags obsahuje pr\xE1zdn\xFD n\xE1zev zna\u010Dky."
        );
      }
      if (typeof attributes === "boolean" || typeof attributes === "string") {
        result[tag] = attributes;
        continue;
      }
      if (Array.isArray(attributes)) {
        result[tag] = parseStringList(
          attributes,
          `htmlPolicy.allowedTags.${tag}`
        );
        continue;
      }
      throw new Error(
        `Texyla: htmlPolicy.allowedTags.${tag} mus\xED b\xFDt boolean, \u0159et\u011Bzec nebo pole \u0159et\u011Bzc\u016F.`
      );
    }
    return result;
  }
  function parseStringList(value, path) {
    if (typeof value === "boolean") {
      return value;
    }
    if (!Array.isArray(value)) {
      throw new Error(`${path} mus\xED b\xFDt boolean nebo pole \u0159et\u011Bzc\u016F.`);
    }
    const result = [];
    for (let i = 0; i < value.length; i++) {
      if (typeof value[i] !== "string") {
        throw new Error(`${path}[${i}] mus\xED b\xFDt \u0159et\u011Bzec.`);
      }
      result.push(value[i]);
    }
    return result;
  }
  function assertExactKeys(value, expected, path) {
    const expectedSet = new Set(expected);
    for (const key of expected) {
      if (!Object.prototype.hasOwnProperty.call(value, key)) {
        throw new Error(`${path}: chyb\xED povinn\xE1 vlastnost "${key}".`);
      }
    }
    for (const key of Object.keys(value)) {
      if (!expectedSet.has(key)) {
        throw new Error(`${path}: nezn\xE1m\xE1 vlastnost "${key}".`);
      }
    }
  }
  function isSafeInteger(value) {
    return typeof value === "number" && Number.isSafeInteger(value);
  }
  function isObject2(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value);
  }

  // Texyla/Js/library.ts
  var Library = class {
    constructor() {
      this.instancesByTextarea = /* @__PURE__ */ new WeakMap();
      this.instances = [];
      this.globalErrors = [];
    }
    init(textarea, options = {}) {
      if (!(textarea instanceof HTMLTextAreaElement)) {
        throw new TypeError("Texyla.init: prvn\xED parametr mus\xED b\xFDt HTMLTextAreaElement.");
      }
      const existing = this.instancesByTextarea.get(textarea);
      if (existing) {
        return existing;
      }
      const config = readConfigFromTextarea(textarea);
      const instance = new Instance(textarea, config, options, (inst) => {
        this.removeFromRegistry(textarea, inst);
      });
      this.instancesByTextarea.set(textarea, instance);
      this.instances.push(instance);
      try {
        instance.init();
      } catch (err) {
        this.instancesByTextarea.delete(textarea);
        const idx = this.instances.indexOf(instance);
        if (idx !== -1) this.instances.splice(idx, 1);
        throw err;
      }
      return instance;
    }
    initAll(root = document, options = {}) {
      const textareas = root.querySelectorAll("textarea[data-texyla-config]");
      const created = [];
      for (const textarea of Array.from(textareas)) {
        try {
          const instance = this.init(textarea, options);
          created.push(instance);
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          this.globalErrors.push({
            code: "INIT_FAILED",
            message,
            severity: "error",
            source: "instance",
            timestamp: Date.now()
          });
          console.error("Texyla.initAll: inicializace textarea selhala:", textarea, err);
        }
      }
      return created;
    }
    getInstance(textarea) {
      return this.instancesByTextarea.get(textarea) ?? null;
    }
    getInstances() {
      return Object.freeze([...this.instances]);
    }
    destroy(textarea) {
      const instance = this.instancesByTextarea.get(textarea);
      if (!instance) return;
      instance.destroy();
    }
    destroyAll() {
      for (const instance of [...this.instances]) {
        try {
          instance.destroy();
        } catch (err) {
          console.error("Texyla.destroyAll: ukon\u010Den\xED instance selhalo:", instance, err);
        }
      }
      this.instances.length = 0;
    }
    /** Interní úklid evidence. Volá se z instance.destroy() přes callback. */
    removeFromRegistry(textarea, instance) {
      const current = this.instancesByTextarea.get(textarea);
      if (current === instance) {
        this.instancesByTextarea.delete(textarea);
      }
      const idx = this.instances.indexOf(instance);
      if (idx !== -1) {
        this.instances.splice(idx, 1);
      }
    }
    /** Vrátí globální chyby knihovny (např. z initAll). */
    getGlobalErrors() {
      return Object.freeze([...this.globalErrors]);
    }
    /** Vymaže globální chyby knihovny. */
    clearGlobalErrors() {
      this.globalErrors.length = 0;
    }
  };

  // Texyla/Js/index.ts
  var VERSION = "0.2.0";
  function install() {
    if (typeof window === "undefined") {
      throw new Error("Texyla: vy\u017Eaduje prohl\xED\u017Ee\u010Dov\xE9 prost\u0159ed\xED (window).");
    }
    if (window.Texyla !== void 0) {
      throw new Error(
        "Texyla: window.Texyla ji\u017E existuje. Knihovna jej nesm\xED p\u0159epsat."
      );
    }
    const library = new Library();
    const api = {
      version: VERSION,
      init: (textarea, options) => library.init(textarea, options ?? {}),
      initAll: (root, options) => library.initAll(root ?? document, options ?? {}),
      getInstance: (textarea) => library.getInstance(textarea),
      getInstances: () => library.getInstances(),
      destroy: (textarea) => library.destroy(textarea),
      destroyAll: () => library.destroyAll(),
      getGlobalErrors: () => library.getGlobalErrors()
    };
    window.Texyla = api;
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", () => {
        window.Texyla?.initAll();
      });
    } else {
      window.Texyla?.initAll();
    }
  }
  install();
})();
//# sourceMappingURL=texyla.js.map
