/* Texyla – generováno z Texyla/Js/*.ts, neupravujte ručně. */
"use strict";
(() => {
  // Texyla/Js/lifecycle.ts
  var ALLOWED_TRANSITIONS = {
    created: ["initializing", "failed"],
    initializing: ["ready", "failed"],
    ready: ["destroying"],
    destroying: ["destroyed"],
    destroyed: [],
    failed: ["initializing", "destroying"]
    // destroy i po chybě inicializace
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

  // Texyla/config/endpoint-content-type.json
  var endpoint_content_type_default = {
    request: "application/json; charset=utf-8",
    response: "application/json; charset=utf-8"
  };

  // Texyla/Js/endpoint-content-type.ts
  function getEndpointRequestContentType() {
    return endpoint_content_type_default.request;
  }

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
        headers: { "Content-Type": getEndpointRequestContentType() },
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
        "Could not connect to the endpoint."
      );
    }
    if (!response.ok && response.status !== 422) {
      throw new EndpointClientError(
        "ENDPOINT_HTTP_ERROR",
        `The endpoint returned HTTP ${response.status}.`
      );
    }
    let data;
    try {
      data = await response.json();
    } catch {
      throw new EndpointClientError(
        "ENDPOINT_INVALID_JSON",
        "Invalid JSON in the endpoint response."
      );
    }
    if (!isValidResponse(data)) {
      throw new EndpointClientError(
        "ENDPOINT_INVALID_CONTRACT",
        "The endpoint response does not follow the contract."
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
    for (const item of [...messages.error, ...messages.warning]) {
      if (typeof item !== "object" || item === null) return false;
      if (typeof item.code !== "string") return false;
      if (typeof item.message !== "string") return false;
      if (!isValidParams(item.params)) return false;
    }
    return true;
  }
  function isValidParams(params) {
    if (params === void 0) return true;
    if (typeof params !== "object" || params === null || Array.isArray(params)) {
      return false;
    }
    return Object.values(params).every(
      (value) => typeof value === "string" || typeof value === "number"
    );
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
        enabled: true,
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
        glyph: "''",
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
        enabled: true,
        insert: {
          template: "{text}:[{url}]"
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
        glyph: "[[",
        labelKey: "button.wikilink",
        titleKey: "button.wikilink.title",
        icon: null,
        group: "links",
        menu: "more-links",
        type: "dialog",
        syntax: ["phrase/wikilink"],
        enabled: true,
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
        enabled: true,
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
        glyph: "[^]",
        labelKey: "button.referenceLink",
        titleKey: "button.referenceLink.title",
        icon: null,
        group: "links",
        menu: "more-links",
        type: "dialog",
        syntax: ["link/reference"],
        enabled: true,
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
          template: "{text}\n{level}"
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
                { value: "====", labelKey: "heading.level.1" },
                { value: "----", labelKey: "heading.level.2" }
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
          template: "{level} {text}"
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
                { value: "####", labelKey: "heading.level.1" },
                { value: "###", labelKey: "heading.level.2" },
                { value: "##", labelKey: "heading.level.3" }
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
        enabled: true,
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
        enabled: true,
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
        enabled: true,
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
        enabled: true,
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
        enabled: true,
        insert: {
          template: "/--div .[{modifier}]\n{content}\n\\--"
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
        glyph: "\xB6",
        labelKey: "button.blockText",
        titleKey: "button.blockText.title",
        icon: null,
        group: "block",
        menu: null,
        type: "dialog",
        syntax: ["block/text"],
        enabled: true,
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
        glyph: "\u25A8",
        labelKey: "button.blockComment",
        titleKey: "button.blockComment.title",
        icon: null,
        group: "block",
        menu: null,
        type: "dialog",
        syntax: ["block/comment"],
        enabled: true,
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
        glyph: "\u25A7",
        labelKey: "button.imageReference",
        titleKey: "button.imageReference.title",
        icon: null,
        group: "media",
        menu: null,
        type: "dialog",
        syntax: ["image/definition"],
        enabled: true,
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
      "preview.unknownError": "Nezn\xE1m\xE1 chyba.",
      "preview.source": "Zdrojov\xE9 HTML",
      "dialog.submit": "Vlo\u017Eit",
      "dialog.cancel": "Zru\u0161it",
      "dialog.required": "Vypl\u0148te pros\xEDm povinn\xE1 pole.",
      "dialog.text": "Text",
      "dialog.title": "Vysv\u011Btlen\xED",
      "dialog.url": "URL",
      "dialog.alt": "Popis",
      "dialog.align": "Zarovn\xE1n\xED",
      "dialog.level": "\xDArove\u0148",
      "dialog.rows": "\u0158\xE1dky",
      "dialog.cols": "Sloupce",
      "dialog.header": "Prvn\xED \u0159\xE1dek je hlavi\u010Dka",
      "dialog.lang": "Jazyk",
      "dialog.content": "Obsah",
      "dialog.style": "Styl",
      "dialog.reference": "Odkaz na definici",
      "dialog.modifier": "T\u0159\xEDda",
      "dialog.acronym.title": "Akronym",
      "dialog.link.title": "Odkaz",
      "dialog.heading-surrounded.title": "Nadpis (obklopen\xFD)",
      "dialog.heading-underlined.title": "Nadpis (podtr\u017Een\xFD)",
      "dialog.table.title": "Tabulka",
      "dialog.block-code.title": "Blok k\xF3du",
      "dialog.image.title": "Obr\xE1zek",
      "dialog.span.title": "Text s vlastn\xEDm stylem",
      "errors.title": "Chyby a varov\xE1n\xED",
      "errors.empty": "\u017D\xE1dn\xE9 chyby.",
      "errors.error": "Chyba",
      "errors.warning": "Varov\xE1n\xED",
      "about.title": "O Texyle",
      "about.close": "Zav\u0159\xEDt",
      "about.version": "Verze",
      "about.tagline": "Univerz\xE1ln\xED editor a n\xE1hled pro Texy! 4.",
      "about.docs": "Dokumentace",
      "about.website": "Domovsk\xE1 str\xE1nka",
      "doc.editor": "Editor a toolbar",
      "doc.api": "Ve\u0159ejn\xE9 API",
      "doc.configuration": "Konfigurace",
      "doc.jsonContract": "JSON kontrakt",
      "doc.security": "Bezpe\u010Dnost",
      "language.switch": "Zm\u011Bnit jazyk",
      "message.METHOD_NOT_ALLOWED": "Povolena je jen metoda POST.",
      "message.UNSUPPORTED_MEDIA_TYPE": "Po\u017Eadavek mus\xED m\xEDt Content-Type JSON.",
      "message.REQUEST_TOO_LARGE": "T\u011Blo po\u017Eadavku p\u0159ekra\u010Duje povolenou velikost.",
      "message.INPUT_TOO_LARGE": "Vstupn\xED text p\u0159ekra\u010Duje povolenou d\xE9lku.",
      "message.INTERNAL_ERROR": "Do\u0161lo k vnit\u0159n\xED chyb\u011B.",
      "message.TEXY_INVALID_INPUT": "Neplatn\xFD vstupn\xED text.",
      "message.TEXY_ERROR": "Zpracov\xE1n\xED textu selhalo.",
      "message.INVALID_JSON": "Neplatn\xFD JSON.",
      "message.UNSUPPORTED_VERSION": "Nepodporovan\xE1 verze kontraktu.",
      "message.MISSING_ENDPOINT": "Chyb\xED atribut data-endpoint. N\xE1hled nelze aktualizovat.",
      "message.UNKNOWN_ERROR": "Nezn\xE1m\xE1 chyba p\u0159i aktualizaci n\xE1hledu.",
      "message.ENDPOINT_NETWORK_ERROR": "Nepoda\u0159ilo se p\u0159ipojit k endpointu.",
      "message.ENDPOINT_INVALID_JSON": "Neplatn\xFD JSON v odpov\u011Bdi endpointu.",
      "message.ENDPOINT_INVALID_CONTRACT": "Odpov\u011B\u010F endpointu nem\xE1 platn\xFD kontrakt.",
      "message.UNKNOWN_CONFIG_OPTION": "Nezn\xE1m\xE1 volba \u201E{option}\u201C byla ignorov\xE1na.",
      "message.INVALID_ALLOWED_SYNTAX": "allowedSyntax mus\xED b\xFDt seznam \u0159et\u011Bzc\u016F.",
      "message.INVALID_ALLOWED_SYNTAX_ITEM": "allowedSyntax sm\xED obsahovat jen \u0159et\u011Bzce.",
      "message.UNKNOWN_SYNTAX": "Nezn\xE1m\xE1 syntaxe \u201E{syntax}\u201C byla ignorov\xE1na.",
      "message.INVALID_TEXY_CONFIG": "config mus\xED b\xFDt objekt.",
      "message.UNKNOWN_TEXY_CONFIG_OPTION": "Nezn\xE1m\xE1 volba config \u201E{option}\u201C byla ignorov\xE1na.",
      "message.INVALID_TEXY_CONFIG_VALUE.boolean": "config.{option} mus\xED b\xFDt boolean.",
      "message.INVALID_TEXY_CONFIG_VALUE.string": "config.{option} mus\xED b\xFDt \u0159et\u011Bzec.",
      "message.INVALID_TEXY_CONFIG_VALUE.locale": "config.locale mus\xED b\xFDt jedna z hodnot: {locales}.",
      "message.INVALID_TEXY_CONFIG_VALUE.max_length": "config.{option} sm\xED m\xEDt nejv\xFD\u0161e {max} znak\u016F.",
      "message.INVALID_TEXY_CONFIG_VALUE.range": "config.{option} mus\xED b\xFDt cel\xE9 \u010D\xEDslo od {min} do {max}.",
      "message.INVALID_HTML_POLICY": "htmlPolicy mus\xED b\xFDt objekt.",
      "message.UNKNOWN_HTML_POLICY_OPTION": "Nezn\xE1m\xE1 volba htmlPolicy \u201E{option}\u201C byla ignorov\xE1na.",
      "message.INVALID_HTML_POLICY_VALUE.allowed_tags": "htmlPolicy.allowedTags mus\xED b\xFDt boolean nebo objekt.",
      "message.INVALID_HTML_POLICY_VALUE.bool_or_array": "htmlPolicy.{option} mus\xED b\xFDt boolean nebo pole.",
      "message.INVALID_HTML_POLICY_TAG": "Kl\xED\u010De htmlPolicy.allowedTags mus\xED b\xFDt \u0159et\u011Bzce.",
      "message.INVALID_HTML_POLICY_TAG_VALUE": 'htmlPolicy.allowedTags["{tag}"] mus\xED b\xFDt boolean, \u0159et\u011Bzec nebo pole.',
      "message.INVALID_HTML_POLICY_ATTRIBUTE": 'htmlPolicy.allowedTags["{tag}"] sm\xED obsahovat jen \u0159et\u011Bzce.',
      "message.INVALID_HTML_POLICY_ITEM": "{path} sm\xED obsahovat jen \u0159et\u011Bzce.",
      "message.SERVER_RESTRICTED_SYNTAX": "Syntaxe \u201E{syntax}\u201C nen\xED povolena konfigurac\xED serveru.",
      "message.SERVER_FORCED_CONFIG": "config.{option} byla p\u0159eps\xE1na konfigurac\xED serveru.",
      "message.SERVER_RESTRICTED_HTML_POLICY": "htmlPolicy.{option} byla omezena konfigurac\xED serveru.",
      "message.unknown-syntax": "Syntaxe \u201E{syntax}\u201C je povolena v nastaven\xED Texy, ale Texyla ji nezn\xE1. Z bezpe\u010Dnostn\xEDch d\u016Fvod\u016F byla ignorov\xE1na.",
      "message.INVALID_REQUEST.empty_body": "T\u011Blo po\u017Eadavku je pr\xE1zdn\xE9.",
      "message.INVALID_REQUEST.not_object": "Po\u017Eadavek mus\xED b\xFDt objekt JSON.",
      "message.INVALID_REQUEST.text_not_string": "Pole \u201Etext\u201C mus\xED b\xFDt \u0159et\u011Bzec.",
      "message.INVALID_REQUEST.texy_config_not_object": "Pole \u201EtexyConfig\u201C mus\xED b\xFDt objekt."
    },
    en: {
      "button.bold": "Bold",
      "button.bold.title": "Bold (**text**)",
      "button.italic": "Italic",
      "button.italic.title": "Italic (//text//)",
      "button.boldItalic": "Bold italic",
      "button.boldItalic.title": "Bold italic (***text***)",
      "button.inserted": "Inserted text",
      "button.inserted.title": "Inserted text (++text++)",
      "button.deleted": "Deleted text",
      "button.deleted.title": "Deleted text (--text--)",
      "button.superscript": "Superscript",
      "button.superscript.title": "Superscript (x^^2^^)",
      "button.subscript": "Subscript",
      "button.subscript.title": "Subscript (H__2__O)",
      "button.inlineCode": "Inline code",
      "button.inlineCode.title": "Inline code (`code`)",
      "button.inlineQuote": "Inline quote",
      "button.inlineQuote.title": "Inline quote (>>text<<)",
      "button.acronym": "Acronym",
      "button.acronym.title": 'Acronym with explanation ("et al."((and others)))',
      "button.span": "Styled text",
      "button.span.title": "Text with a custom style",
      "button.notexy": "Disable formatting",
      "button.notexy.title": "Disables Texy for the text (''text'')",
      "button.link": "Link",
      "button.link.title": 'Link ("text":URL)',
      "button.quicklink": "Quick link",
      "button.quicklink.title": "Single-word link",
      "button.wikilink": "Wiki link",
      "button.wikilink.title": "MediaWiki style link ([text | URL])",
      "button.markdownLink": "Markdown link",
      "button.markdownLink.title": "Markdown style link ([text](URL))",
      "button.referenceLink": "Reference link",
      "button.referenceLink.title": "Link to a reference",
      "button.headingUnderlined": "Underlined heading",
      "button.headingUnderlined.title": "Heading underlined (H1 ===)",
      "button.headingSurrounded": "Surrounded heading",
      "button.headingSurrounded.title": "Heading surrounded (==== H1)",
      "button.listBullet": "Bullet list",
      "button.listBullet.title": "Bullet list (- item)",
      "button.listDecimal": "Numbered list",
      "button.listDecimal.title": "Numbered list (1. item)",
      "button.listRoman": "Roman list",
      "button.listRoman.title": "List with Roman numerals (I. item)",
      "button.listAlpha": "Alphabetic list",
      "button.listAlpha.title": "List with letters (a) item)",
      "button.listDefinition": "Definition list",
      "button.listDefinition.title": "Definition list (term: - definition)",
      "button.table": "Table",
      "button.table.title": "Insert a table",
      "button.blockquote": "Block quote",
      "button.blockquote.title": "Block quote (> text)",
      "button.horizline": "Horizontal line",
      "button.horizline.title": "Horizontal line (---)",
      "button.blockCode": "Code block",
      "button.blockCode.title": "Code block (/--code language \u2026 \\--)",
      "button.fencedCode": "Markdown code block",
      "button.fencedCode.title": "Markdown style code block (```language \u2026 ```)",
      "button.blockDiv": "Div block",
      "button.blockDiv.title": "Generic block (/--div \u2026 \\--)",
      "button.blockHtml": "HTML block",
      "button.blockHtml.title": "Block with raw HTML (/--html \u2026 \\--)",
      "button.blockText": "Text block",
      "button.blockText.title": "Unformatted text block (/--text \u2026 \\--)",
      "button.blockComment": "Comment",
      "button.blockComment.title": "Block that is not rendered (/--comment \u2026 \\--)",
      "button.image": "Image",
      "button.image.title": "Insert an image ([* file.jpg *])",
      "button.imageReference": "Reference image",
      "button.imageReference.title": "Image via a reference",
      "group.format": "Formatting",
      "group.links": "Links",
      "group.block": "Blocks",
      "group.media": "Media",
      "menu.moreFormat": "More formatting",
      "menu.moreLinks": "More links",
      "menu.headings": "Headings",
      "menu.lists": "Lists",
      "heading.level.1": "Level 1 (H1)",
      "heading.level.2": "Level 2 (H2)",
      "heading.level.3": "Level 3 (H3)",
      "image.align.none": "No float",
      "image.align.left": "Float left",
      "image.align.right": "Float right",
      "preview.show": "Preview",
      "preview.hide": "Edit",
      "preview.loading": "Loading\u2026",
      "preview.empty": "No content",
      "preview.error": "Preview error",
      "preview.missingEndpoint": "Missing data-endpoint attribute.",
      "preview.unknownError": "Unknown error.",
      "preview.source": "HTML source",
      "dialog.submit": "Insert",
      "dialog.cancel": "Cancel",
      "dialog.required": "Please fill in the required fields.",
      "dialog.text": "Text",
      "dialog.title": "Explanation",
      "dialog.url": "URL",
      "dialog.alt": "Description",
      "dialog.align": "Alignment",
      "dialog.level": "Level",
      "dialog.rows": "Rows",
      "dialog.cols": "Columns",
      "dialog.header": "First row is a header",
      "dialog.lang": "Language",
      "dialog.content": "Content",
      "dialog.style": "Style",
      "dialog.reference": "Reference name",
      "dialog.modifier": "Class",
      "dialog.acronym.title": "Acronym",
      "dialog.link.title": "Link",
      "dialog.heading-surrounded.title": "Heading (surrounded)",
      "dialog.heading-underlined.title": "Heading (underlined)",
      "dialog.table.title": "Table",
      "dialog.block-code.title": "Code block",
      "dialog.image.title": "Image",
      "dialog.span.title": "Text with a custom style",
      "errors.title": "Errors and warnings",
      "errors.empty": "No errors.",
      "errors.error": "Error",
      "errors.warning": "Warning",
      "about.title": "About Texyla",
      "about.close": "Close",
      "about.version": "Version",
      "about.tagline": "Universal editor and preview for Texy! 4.",
      "about.docs": "Documentation",
      "about.website": "Website",
      "doc.editor": "Editor and toolbar",
      "doc.api": "Public API",
      "doc.configuration": "Configuration",
      "doc.jsonContract": "JSON contract",
      "doc.security": "Security",
      "language.switch": "Change language",
      "message.METHOD_NOT_ALLOWED": "Only POST is allowed.",
      "message.UNSUPPORTED_MEDIA_TYPE": "The request must have a JSON Content-Type.",
      "message.REQUEST_TOO_LARGE": "Request body exceeds the allowed size.",
      "message.INPUT_TOO_LARGE": "Input text exceeds the allowed length.",
      "message.INTERNAL_ERROR": "An internal error occurred.",
      "message.TEXY_INVALID_INPUT": "Invalid input text.",
      "message.TEXY_ERROR": "Text processing failed.",
      "message.INVALID_JSON": "Invalid JSON.",
      "message.UNSUPPORTED_VERSION": "Unsupported contract version.",
      "message.MISSING_ENDPOINT": "The data-endpoint attribute is missing. The preview cannot be updated.",
      "message.UNKNOWN_ERROR": "Unknown error while updating the preview.",
      "message.ENDPOINT_NETWORK_ERROR": "Could not connect to the endpoint.",
      "message.ENDPOINT_INVALID_JSON": "Invalid JSON in the endpoint response.",
      "message.ENDPOINT_INVALID_CONTRACT": "The endpoint response does not follow the contract.",
      "message.UNKNOWN_CONFIG_OPTION": 'Unknown configuration option "{option}" was ignored.',
      "message.INVALID_ALLOWED_SYNTAX": "allowedSyntax must be a list of strings.",
      "message.INVALID_ALLOWED_SYNTAX_ITEM": "allowedSyntax must contain only strings.",
      "message.UNKNOWN_SYNTAX": 'Unknown syntax "{syntax}" was ignored.',
      "message.INVALID_TEXY_CONFIG": "config must be an object.",
      "message.UNKNOWN_TEXY_CONFIG_OPTION": 'Unknown config option "{option}" was ignored.',
      "message.INVALID_TEXY_CONFIG_VALUE.boolean": "config.{option} must be a boolean.",
      "message.INVALID_TEXY_CONFIG_VALUE.string": "config.{option} must be a string.",
      "message.INVALID_TEXY_CONFIG_VALUE.locale": "config.locale must be one of: {locales}.",
      "message.INVALID_TEXY_CONFIG_VALUE.max_length": "config.{option} must be at most {max} characters.",
      "message.INVALID_TEXY_CONFIG_VALUE.range": "config.{option} must be an integer between {min} and {max}.",
      "message.INVALID_HTML_POLICY": "htmlPolicy must be an object.",
      "message.UNKNOWN_HTML_POLICY_OPTION": 'Unknown htmlPolicy option "{option}" was ignored.',
      "message.INVALID_HTML_POLICY_VALUE.allowed_tags": "htmlPolicy.allowedTags must be a boolean or object.",
      "message.INVALID_HTML_POLICY_VALUE.bool_or_array": "htmlPolicy.{option} must be a boolean or array.",
      "message.INVALID_HTML_POLICY_TAG": "htmlPolicy.allowedTags keys must be strings.",
      "message.INVALID_HTML_POLICY_TAG_VALUE": 'htmlPolicy.allowedTags["{tag}"] must be a boolean, string, or array.',
      "message.INVALID_HTML_POLICY_ATTRIBUTE": 'htmlPolicy.allowedTags["{tag}"] must contain only strings.',
      "message.INVALID_HTML_POLICY_ITEM": "{path} must contain only strings.",
      "message.SERVER_RESTRICTED_SYNTAX": 'Syntax "{syntax}" is not allowed by the server configuration.',
      "message.SERVER_FORCED_CONFIG": "config.{option} was overridden by the server configuration.",
      "message.SERVER_RESTRICTED_HTML_POLICY": "htmlPolicy.{option} was restricted by the server configuration.",
      "message.unknown-syntax": 'Syntax "{syntax}" is enabled in your Texy configuration, but Texyla does not know it. It was ignored for security reasons.',
      "message.INVALID_REQUEST.empty_body": "The request body is empty.",
      "message.INVALID_REQUEST.not_object": "The request must be a JSON object.",
      "message.INVALID_REQUEST.text_not_string": 'The "text" field must be a string.',
      "message.INVALID_REQUEST.texy_config_not_object": 'The "texyConfig" field must be an object.'
    }
  };

  // Texyla/Js/button-registry.ts
  var cachedButtons = null;
  var cachedGroups = null;
  var cachedMenus = null;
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
  function getMenus() {
    if (cachedMenus !== null) return cachedMenus;
    cachedMenus = validateMenus(button_map_default.menus);
    return cachedMenus;
  }
  var DEFAULT_LANGUAGE = "cs";
  function getAvailableLanguages() {
    return Object.keys(translations_default);
  }
  function resolveLanguage(requested) {
    if (typeof requested === "string") {
      const normalized = requested.trim().toLowerCase();
      if (getAvailableLanguages().includes(normalized)) {
        return normalized;
      }
    }
    return DEFAULT_LANGUAGE;
  }
  function getTranslations(language) {
    const all = translations_default;
    return all[language] ?? {};
  }
  function localizeMessage(language, code, fallback, params = {}) {
    const dictionary = getTranslations(language);
    const reason = params.reason;
    const template = (typeof reason === "string" ? dictionary[`message.${code}.${reason}`] : void 0) ?? dictionary[`message.${code}`];
    if (template === void 0) {
      return fallback;
    }
    let unresolved = false;
    const text = template.replace(/\{(\w+)\}/g, (_match, name) => {
      const value = params[name];
      if (value === void 0) {
        unresolved = true;
        return "";
      }
      return String(value);
    });
    return unresolved ? fallback : text;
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
      if (item.type === "dialog") {
        validateDialog(item.dialog, i);
      }
      if (item.insert !== void 0) {
        validateInsert(item.insert, i);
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
  function validateMenus(value) {
    if (!Array.isArray(value)) {
      throw new Error("Texyla: button-map.json: menus mus\xED b\xFDt pole.");
    }
    const result = [];
    for (let i = 0; i < value.length; i++) {
      const item = value[i];
      if (!isObject(item)) {
        throw new Error(`Texyla: button-map.json: menus[${i}] mus\xED b\xFDt objekt.`);
      }
      if (typeof item.id !== "string" || typeof item.labelKey !== "string") {
        throw new Error(`Texyla: button-map.json: menus[${i}] mus\xED m\xEDt id a labelKey.`);
      }
      result.push(item);
    }
    return result;
  }
  function validateDialog(value, index) {
    if (!isObject(value)) {
      throw new Error(`Texyla: button-map.json: buttons[${index}].dialog mus\xED b\xFDt objekt.`);
    }
    if (typeof value.id !== "string" || value.id === "") {
      throw new Error(`Texyla: button-map.json: buttons[${index}].dialog.id mus\xED b\xFDt nepr\xE1zdn\xFD \u0159et\u011Bzec.`);
    }
    if (!Array.isArray(value.fields) || value.fields.length === 0) {
      throw new Error(`Texyla: button-map.json: buttons[${index}].dialog.fields mus\xED b\xFDt nepr\xE1zdn\xE9 pole.`);
    }
    const types = ["text", "url", "textarea", "number", "select", "checkbox"];
    for (const field of value.fields) {
      if (!isObject(field) || typeof field.name !== "string") {
        throw new Error(`Texyla: button-map.json: buttons[${index}].dialog.fields obsahuje pole bez jm\xE9na.`);
      }
      if (typeof field.type !== "string" || !types.includes(field.type)) {
        throw new Error(`Texyla: button-map.json: pole dialogu "${field.name}" m\xE1 neplatn\xFD typ.`);
      }
      if (field.type === "select" && !Array.isArray(field.options)) {
        throw new Error(`Texyla: button-map.json: pole dialogu "${field.name}" mus\xED m\xEDt options.`);
      }
    }
  }
  function validateInsert(value, index) {
    if (!isObject(value)) {
      throw new Error(`Texyla: button-map.json: buttons[${index}].insert mus\xED b\xFDt objekt.`);
    }
    for (const key of ["before", "after", "placeholder", "template"]) {
      const part = value[key];
      if (part !== void 0 && typeof part !== "string") {
        throw new Error(`Texyla: button-map.json: buttons[${index}].insert.${key} mus\xED b\xFDt \u0159et\u011Bzec.`);
      }
    }
  }
  function isObject(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value);
  }

  // Texyla/Js/selection.ts
  function getSelection(textarea) {
    const start = textarea.selectionStart ?? 0;
    const end = textarea.selectionEnd ?? 0;
    return {
      start,
      end,
      text: textarea.value.substring(start, end),
      isEmpty: start === end
    };
  }
  function replaceSelection(textarea, text) {
    const start = textarea.selectionStart ?? 0;
    const end = textarea.selectionEnd ?? 0;
    textarea.value = textarea.value.substring(0, start) + text + textarea.value.substring(end);
    const newPos = start + text.length;
    textarea.selectionStart = newPos;
    textarea.selectionEnd = newPos;
    textarea.focus();
  }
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

  // Texyla/Js/dialog-forms.ts
  function isBlockDialog(button) {
    return button.id === "table" || button.id === "block-code" || button.id.startsWith("heading-");
  }
  function initialDialogValues(button, selection) {
    const values = {};
    for (const field of button.dialog?.fields ?? []) {
      values[field.name] = initialValue(field, selection);
    }
    return values;
  }
  function initialValue(field, selection) {
    switch (field.type) {
      case "select":
        return field.options?.[0]?.value ?? "";
      case "number":
        return "3";
      case "checkbox":
        return "1";
      default:
        if (field.name === "text" || field.name === "content") {
          return selection.text;
        }
        return "";
    }
  }
  function buildDialogInsertion(button, values) {
    switch (button.id) {
      case "table":
        return buildTable(values);
      case "image":
        return buildImage(values);
      case "span":
        return buildSpan(values);
      default:
        return renderTemplate(button.insert?.template, values);
    }
  }
  function buildTable(values) {
    const rows = clampInteger(values.rows, 1, 50, 3);
    const cols = clampInteger(values.cols, 1, 20, 3);
    const header = values.header === "1";
    const emptyCells = Array.from({ length: cols }, () => "  ");
    const line = (cells) => `| ${cells.join(" | ")} |`;
    const lines = [];
    let bodyRows = rows;
    if (header) {
      lines.push(line(emptyCells));
      lines.push(
        `|${Array.from({ length: cols }, () => "----").join("|")}|`
      );
      bodyRows = Math.max(0, rows - 1);
    }
    for (let i = 0; i < bodyRows; i++) {
      lines.push(line(emptyCells));
    }
    return lines.join("\n");
  }
  function buildImage(values) {
    const url = (values.url ?? "").trim();
    if (url === "") {
      return null;
    }
    const alt = (values.alt ?? "").trim();
    const align = values.align ?? "";
    const altPart = alt === "" ? "" : ` .(${alt})`;
    const closing = align === "" ? " *" : align;
    return `[* ${url}${altPart}${closing}]`;
  }
  function buildSpan(values) {
    const text = (values.text ?? "").trim();
    const style = (values.style ?? "").trim();
    if (text === "" || style === "") {
      return null;
    }
    return `"${text} .{${style}}"`;
  }
  function renderTemplate(template, values) {
    if (template === void 0 || template === "") {
      return null;
    }
    const rendered = template.replace(
      /\{([a-zA-Z0-9_-]+)\}/g,
      (_match, name) => values[name] ?? ""
    );
    return rendered.replace(/[ \t]+$/gm, "").trim();
  }
  function clampInteger(value, min, max, fallback) {
    const parsed = Number.parseInt(value ?? "", 10);
    if (Number.isNaN(parsed)) {
      return fallback;
    }
    return Math.min(max, Math.max(min, parsed));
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
        void openDialog(context);
        break;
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
  async function openDialog(context) {
    const { textarea, button, dialogs, translations, onError } = context;
    const definition = button.dialog;
    if (definition === void 0) {
      onError(
        "DIALOG_INVALID",
        `Texyla: tla\u010D\xEDtko "${button.id}" nem\xE1 definici dialogu.`
      );
      return;
    }
    const selection = getSelection(textarea);
    let values;
    try {
      values = await dialogs.open({
        title: translations[`dialog.${button.id}.title`] ?? translations[button.labelKey] ?? button.id,
        fields: definition.fields,
        labels: {
          submit: translations["dialog.submit"] ?? "Insert",
          cancel: translations["dialog.cancel"] ?? "Cancel",
          required: translations["dialog.required"] ?? "Fill in the required fields."
        },
        translate: (key) => translations[key] ?? null,
        initial: initialDialogValues(button, selection)
      });
    } catch (err) {
      onError(
        "DIALOG_ERROR",
        err instanceof Error ? err.message : String(err)
      );
      return;
    }
    if (values === null) {
      return;
    }
    const insertion = buildDialogInsertion(button, values);
    if (insertion === null) {
      onError(
        "DIALOG_INVALID",
        `Texyla: z dialogu "${button.id}" ne\u0161lo sestavit text.`
      );
      return;
    }
    const replacesSelection = definition.fields.some(
      (field) => field.name === "text"
    );
    if (isBlockDialog(button)) {
      insertBlock(textarea, insertion, replacesSelection);
    } else if (replacesSelection) {
      replaceSelection(textarea, insertion);
    } else {
      insertAtCursor(textarea, insertion);
    }
  }
  function insertBlock(textarea, text, replace) {
    const start = textarea.selectionStart ?? 0;
    const end = replace ? textarea.selectionEnd ?? start : start;
    const value = textarea.value;
    const before = value.slice(0, start);
    const after = value.slice(end);
    const prefix = before === "" || before.endsWith("\n") ? "" : "\n\n";
    const suffix = after === "" || after.startsWith("\n") ? "" : "\n";
    const inserted = prefix + text + suffix;
    textarea.value = before + inserted + after;
    const caret = start + inserted.length;
    textarea.selectionStart = caret;
    textarea.selectionEnd = caret;
    textarea.focus();
  }

  // Texyla/Js/toolbar.ts
  function buildToolbar(container, config, textarea, iconUrl2, dialogs, onError, language = DEFAULT_LANGUAGE) {
    const toolbar = document.createElement("div");
    toolbar.className = "texyla-toolbar";
    toolbar.setAttribute("role", "toolbar");
    const translations = getTranslations(language);
    const groups = getGroups();
    const buttons = getAvailableButtons(config.allowedSyntax);
    const menus = /* @__PURE__ */ new Map();
    for (const menu of getMenus()) {
      menus.set(menu.id, menu);
    }
    const buttonsByGroup = /* @__PURE__ */ new Map();
    for (const button of buttons) {
      const list = buttonsByGroup.get(button.group) ?? [];
      list.push(button);
      buttonsByGroup.set(button.group, list);
    }
    const context = {
      textarea,
      translations,
      iconUrl: iconUrl2,
      dialogs,
      onError
    };
    const openMenus = /* @__PURE__ */ new Set();
    const registry = {
      add: (closer) => {
        openMenus.add(closer);
      },
      remove: (closer) => {
        openMenus.delete(closer);
      },
      closeAll: (except) => {
        for (const closer of [...openMenus]) {
          if (closer !== except) {
            closer();
          }
        }
      }
    };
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
      const renderedMenus = /* @__PURE__ */ new Set();
      for (const button of groupButtons) {
        if (button.menu !== null) {
          const definition = menus.get(button.menu);
          if (definition !== void 0) {
            if (renderedMenus.has(button.menu)) {
              continue;
            }
            renderedMenus.add(button.menu);
            toolbar.appendChild(
              buildMenu(
                definition,
                groupButtons.filter((item) => item.menu === button.menu),
                context,
                registry
              )
            );
            continue;
          }
        }
        toolbar.appendChild(buildButton(button, context));
      }
    }
    const system = document.createElement("div");
    system.className = "texyla-toolbar__system";
    toolbar.appendChild(system);
    container.appendChild(toolbar);
    return {
      element: toolbar,
      system,
      closeMenus: () => {
        registry.closeAll();
      }
    };
  }
  function buildSeparator() {
    const separator = document.createElement("span");
    separator.className = "texyla-toolbar__separator";
    separator.setAttribute("aria-hidden", "true");
    return separator;
  }
  function buildMenu(menu, items, context, registry) {
    const wrapper = document.createElement("div");
    wrapper.className = "texyla-toolbar__menu";
    const trigger = document.createElement("button");
    trigger.type = "button";
    trigger.className = "texyla-toolbar__btn texyla-toolbar__btn--menu";
    trigger.dataset.menuId = menu.id;
    const title = context.translations[menu.labelKey] ?? menu.id;
    trigger.title = title;
    trigger.setAttribute("aria-label", title);
    trigger.setAttribute("aria-haspopup", "true");
    trigger.setAttribute("aria-expanded", "false");
    const first = items[0];
    if (first !== void 0) {
      const glyph = firstGlyph(first);
      if (glyph !== null) {
        const span = document.createElement("span");
        span.className = "texyla-toolbar__glyph";
        if ([...glyph].length > 1) {
          span.classList.add("texyla-toolbar__glyph--wide");
        }
        span.setAttribute("aria-hidden", "true");
        span.textContent = glyph;
        trigger.appendChild(span);
      } else if (typeof first.icon === "string" && first.icon !== "") {
        const img = document.createElement("img");
        img.src = context.iconUrl(first.icon);
        img.alt = "";
        img.className = "texyla-toolbar__icon";
        trigger.appendChild(img);
      }
    }
    const caret = document.createElement("span");
    caret.className = "texyla-toolbar__caret";
    caret.setAttribute("aria-hidden", "true");
    caret.textContent = "\u25BE";
    trigger.appendChild(caret);
    const panel = document.createElement("div");
    panel.className = "texyla-toolbar__menu-panel";
    panel.setAttribute("role", "menu");
    panel.hidden = true;
    let documentClick = null;
    const close = () => {
      if (panel.hidden) {
        return;
      }
      panel.hidden = true;
      trigger.setAttribute("aria-expanded", "false");
      registry.remove(close);
      if (documentClick !== null) {
        document.removeEventListener("click", documentClick);
        documentClick = null;
      }
    };
    const open = () => {
      registry.closeAll(close);
      panel.hidden = false;
      trigger.setAttribute("aria-expanded", "true");
      registry.add(close);
      documentClick = (event) => {
        if (!wrapper.contains(event.target)) {
          close();
        }
      };
      document.addEventListener("click", documentClick);
      const firstItem = panel.querySelector(
        ".texyla-toolbar__menu-item"
      );
      firstItem?.focus();
    };
    for (const item of items) {
      panel.appendChild(buildMenuItem(item, context, close));
    }
    trigger.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (panel.hidden) {
        open();
      } else {
        close();
      }
    });
    panel.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        close();
        trigger.focus();
      }
    });
    wrapper.appendChild(trigger);
    wrapper.appendChild(panel);
    return wrapper;
  }
  function buildMenuItem(button, context, close) {
    const item = document.createElement("button");
    item.type = "button";
    item.className = "texyla-toolbar__menu-item";
    item.dataset.buttonId = button.id;
    item.setAttribute("role", "menuitem");
    const label = context.translations[button.labelKey] ?? button.id;
    const title = context.translations[button.titleKey] ?? label;
    item.title = title;
    const glyph = firstGlyph(button);
    if (glyph !== null) {
      const span = document.createElement("span");
      span.className = "texyla-toolbar__menu-glyph";
      span.setAttribute("aria-hidden", "true");
      span.textContent = glyph;
      item.appendChild(span);
    }
    const text = document.createElement("span");
    text.className = "texyla-toolbar__menu-label";
    text.textContent = label;
    item.appendChild(text);
    item.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      close();
      try {
        executeAction({ ...context, button });
      } catch (err) {
        context.onError(
          "ACTION_ERROR",
          err instanceof Error ? err.message : String(err)
        );
      }
    });
    return item;
  }
  function firstGlyph(button) {
    return typeof button.glyph === "string" && button.glyph !== "" ? button.glyph : null;
  }
  function buildButton(button, context) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "texyla-toolbar__btn";
    btn.dataset.buttonId = button.id;
    const label = context.translations[button.labelKey] ?? button.id;
    const title = context.translations[button.titleKey] ?? label;
    btn.title = title;
    btn.setAttribute("aria-label", title);
    const hasIcon = typeof button.icon === "string" && button.icon !== "";
    const glyph = firstGlyph(button);
    if (typeof button.icon === "string" && button.icon !== "") {
      const img = document.createElement("img");
      img.src = context.iconUrl(button.icon);
      img.alt = "";
      img.className = "texyla-toolbar__icon";
      img.addEventListener("error", () => {
        btn.dataset.noIcon = "1";
      });
      btn.appendChild(img);
    } else if (glyph !== null) {
      btn.dataset.noIcon = "1";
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
        executeAction({ ...context, button });
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        context.onError("ACTION_ERROR", message);
      }
    });
    return btn;
  }

  // Texyla/Js/dialog.ts
  var dialogCounter = 0;
  var DialogManager = class {
    constructor(container) {
      this.container = container;
      this.current = null;
    }
    isOpen() {
      return this.current !== null;
    }
    /**
     * Otevře dialog a vrátí vyplněné hodnoty, nebo null při zrušení.
     * Otevřený dialog se vždy nejdřív zavře.
     */
    open(request) {
      this.close();
      return new Promise((resolve) => {
        const built = this.build(request, resolve);
        this.current = { element: built.overlay, finish: built.finish };
        this.container.appendChild(built.overlay);
        built.focus();
      });
    }
    /** Zavře otevřený dialog bez výsledku. */
    close() {
      this.current?.finish(null);
    }
    /**
     * Otevře dialog s připraveným obsahem a jediným tlačítkem pro zavření.
     */
    openContent(request) {
      this.close();
      return new Promise((resolve) => {
        const titleId = `texyla-dialog-title-${++dialogCounter}`;
        const previousFocus = document.activeElement;
        const restoreFocus = previousFocus !== null && "focus" in previousFocus ? previousFocus : null;
        const overlay = document.createElement("div");
        overlay.className = "texyla-dialog-overlay";
        const dialog = document.createElement("div");
        dialog.className = "texyla-dialog";
        dialog.setAttribute("role", "dialog");
        dialog.setAttribute("aria-modal", "true");
        dialog.setAttribute("aria-labelledby", titleId);
        const title = document.createElement("h2");
        title.className = "texyla-dialog__title";
        title.id = titleId;
        title.textContent = request.title;
        const body = document.createElement("div");
        body.className = "texyla-dialog__content";
        body.appendChild(request.content);
        const footer = document.createElement("div");
        footer.className = "texyla-dialog__footer";
        const closeButton = document.createElement("button");
        closeButton.type = "button";
        closeButton.className = "texyla-dialog__button texyla-dialog__button--submit";
        closeButton.textContent = request.closeLabel;
        footer.appendChild(closeButton);
        dialog.appendChild(title);
        dialog.appendChild(body);
        dialog.appendChild(footer);
        overlay.appendChild(dialog);
        const finish = () => {
          if (!overlay.isConnected) {
            return;
          }
          overlay.remove();
          if (restoreFocus !== null && restoreFocus.isConnected) {
            restoreFocus.focus();
          }
          resolve();
        };
        closeButton.addEventListener("click", () => finish());
        overlay.addEventListener("click", (event) => {
          if (event.target === overlay) {
            finish();
          }
        });
        overlay.addEventListener("keydown", (event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            finish();
          }
        });
        this.current = { element: overlay, finish: () => finish() };
        this.container.appendChild(overlay);
        closeButton.focus();
      });
    }
    build(request, resolve) {
      const dialogCounterId = `texyla-dialog-title-${++dialogCounter}`;
      const previousFocus = document.activeElement;
      const restoreFocus = previousFocus !== null && "focus" in previousFocus ? previousFocus : null;
      const controls = /* @__PURE__ */ new Map();
      const overlay = document.createElement("div");
      overlay.className = "texyla-dialog-overlay";
      const dialog = document.createElement("div");
      dialog.className = "texyla-dialog";
      dialog.setAttribute("role", "dialog");
      dialog.setAttribute("aria-modal", "true");
      dialog.setAttribute("aria-labelledby", dialogCounterId);
      const title = document.createElement("h2");
      title.className = "texyla-dialog__title";
      title.id = dialogCounterId;
      title.textContent = request.title;
      dialog.appendChild(title);
      const form = document.createElement("form");
      form.className = "texyla-dialog__form";
      form.setAttribute("novalidate", "novalidate");
      for (const field of request.fields) {
        form.appendChild(this.buildField(field, request, controls));
      }
      const error = document.createElement("p");
      error.className = "texyla-dialog__error";
      error.setAttribute("role", "alert");
      error.hidden = true;
      form.appendChild(error);
      const footer = document.createElement("div");
      footer.className = "texyla-dialog__footer";
      const cancel = document.createElement("button");
      cancel.type = "button";
      cancel.className = "texyla-dialog__button texyla-dialog__button--cancel";
      cancel.textContent = request.labels.cancel;
      cancel.addEventListener("click", () => finish(null));
      const submit = document.createElement("button");
      submit.type = "submit";
      submit.className = "texyla-dialog__button texyla-dialog__button--submit";
      submit.textContent = request.labels.submit;
      footer.appendChild(cancel);
      footer.appendChild(submit);
      form.appendChild(footer);
      dialog.appendChild(form);
      overlay.appendChild(dialog);
      const finish = (result) => {
        if (!overlay.isConnected) {
          return;
        }
        overlay.remove();
        if (restoreFocus !== null && restoreFocus.isConnected) {
          restoreFocus.focus();
        }
        resolve(result);
      };
      form.addEventListener("submit", (event) => {
        event.preventDefault();
        const values = this.collect(request.fields, controls);
        const missing = this.validate(request.fields, controls);
        if (missing) {
          error.textContent = request.labels.required;
          error.hidden = false;
          missing.focus();
          return;
        }
        finish(values);
      });
      overlay.addEventListener("click", (event) => {
        if (event.target === overlay) {
          finish(null);
        }
      });
      overlay.addEventListener("keydown", (event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          finish(null);
        }
      });
      return {
        overlay,
        finish,
        focus: () => {
          const first = controls.values().next();
          if (!first.done) {
            first.value.focus();
          }
        }
      };
    }
    buildField(field, request, controls) {
      const wrapper = document.createElement("div");
      wrapper.className = "texyla-dialog__field";
      const controlId = `texyla-dialog-field-${dialogCounter}-${field.name}`;
      const labelText = request.translate(`dialog.${field.name}`) ?? request.translate(`dialog.field.${field.name}`) ?? field.name;
      const label = document.createElement("label");
      label.className = "texyla-dialog__label";
      label.htmlFor = controlId;
      label.textContent = labelText;
      let control;
      switch (field.type) {
        case "textarea": {
          const textarea = document.createElement("textarea");
          textarea.rows = 4;
          control = textarea;
          break;
        }
        case "select": {
          const select = document.createElement("select");
          for (const option of field.options ?? []) {
            const element = document.createElement("option");
            element.value = option.value;
            element.textContent = request.translate(option.labelKey) ?? option.value;
            select.appendChild(element);
          }
          control = select;
          break;
        }
        case "checkbox": {
          const input = document.createElement("input");
          input.type = "checkbox";
          control = input;
          break;
        }
        case "number": {
          const input = document.createElement("input");
          input.type = "number";
          if (field.min !== void 0) {
            input.min = String(field.min);
          }
          if (field.max !== void 0) {
            input.max = String(field.max);
          }
          control = input;
          break;
        }
        case "url": {
          const input = document.createElement("input");
          input.type = "url";
          control = input;
          break;
        }
        default: {
          const input = document.createElement("input");
          input.type = "text";
          control = input;
          break;
        }
      }
      control.id = controlId;
      control.className = "texyla-dialog__input";
      if (field.required === true && field.type !== "checkbox") {
        control.setAttribute("aria-required", "true");
      }
      const initial = request.initial?.[field.name];
      const fallback = field.type === "select" ? field.options?.[0]?.value ?? "" : field.type === "number" ? "3" : field.type === "checkbox" ? "1" : "";
      const value = initial ?? fallback;
      if (field.type === "checkbox") {
        control.checked = value === "1";
        wrapper.appendChild(control);
        wrapper.appendChild(label);
      } else {
        control.value = value;
        wrapper.appendChild(label);
        wrapper.appendChild(control);
      }
      controls.set(field.name, control);
      return wrapper;
    }
    collect(fields, controls) {
      const values = {};
      for (const field of fields) {
        const control = controls.get(field.name);
        if (control === void 0) {
          continue;
        }
        if (field.type === "checkbox") {
          values[field.name] = control.checked ? "1" : "";
        } else {
          values[field.name] = control.value;
        }
      }
      return values;
    }
    /** Vrátí první neplatný ovládací prvek, nebo null. */
    validate(fields, controls) {
      for (const field of fields) {
        const control = controls.get(field.name);
        if (control === void 0) {
          continue;
        }
        control.removeAttribute("aria-invalid");
        if (field.required === true && field.type !== "checkbox" && control.value.trim() === "") {
          control.setAttribute("aria-invalid", "true");
          return control;
        }
        if (field.type === "number" && control.value.trim() !== "") {
          const value = Number(control.value);
          if (Number.isNaN(value) || field.min !== void 0 && value < field.min) {
            control.setAttribute("aria-invalid", "true");
            return control;
          }
        }
      }
      return null;
    }
  };

  // Texyla/Js/about.ts
  function buildAboutContent(options) {
    const root = document.createElement("div");
    root.className = "texyla-about";
    const head = document.createElement("div");
    head.className = "texyla-about__head";
    const logo = document.createElement("img");
    logo.className = "texyla-about__logo";
    logo.src = options.logoUrl;
    logo.alt = "";
    head.appendChild(logo);
    const titles = document.createElement("div");
    const name = document.createElement("strong");
    name.className = "texyla-about__name";
    name.textContent = "Texyla";
    const version = document.createElement("span");
    version.className = "texyla-about__version";
    version.textContent = `${options.strings.version} ${options.version}`;
    titles.appendChild(name);
    titles.appendChild(version);
    head.appendChild(titles);
    root.appendChild(head);
    const tagline = document.createElement("p");
    tagline.className = "texyla-about__tagline";
    tagline.textContent = options.strings.tagline;
    root.appendChild(tagline);
    if (options.docs.length > 0) {
      const heading = document.createElement("h3");
      heading.className = "texyla-about__heading";
      heading.textContent = options.strings.docs;
      root.appendChild(heading);
      const list = document.createElement("ul");
      list.className = "texyla-about__links";
      for (const doc of options.docs) {
        const item = document.createElement("li");
        const link = document.createElement("a");
        link.href = doc.href;
        link.target = "_blank";
        link.rel = "noopener";
        link.textContent = doc.label;
        item.appendChild(link);
        list.appendChild(item);
      }
      root.appendChild(list);
    }
    const website = document.createElement("p");
    website.className = "texyla-about__website";
    const websiteLink = document.createElement("a");
    websiteLink.href = options.website;
    websiteLink.target = "_blank";
    websiteLink.rel = "noopener";
    websiteLink.textContent = options.website;
    website.textContent = `${options.strings.website}: `;
    website.appendChild(websiteLink);
    root.appendChild(website);
    return root;
  }

  // Texyla/Js/notices.ts
  function buildErrorsContent(errors, strings) {
    const root = document.createElement("div");
    root.className = "texyla-errors";
    if (errors.length === 0) {
      const empty = document.createElement("p");
      empty.className = "texyla-errors__empty";
      empty.textContent = strings.empty;
      root.appendChild(empty);
      return root;
    }
    const list = document.createElement("ul");
    list.className = "texyla-errors__list";
    for (const error of errors) {
      const item = document.createElement("li");
      item.className = `texyla-errors__item texyla-errors__item--${error.severity}`;
      const head = document.createElement("div");
      head.className = "texyla-errors__head";
      const severity = document.createElement("span");
      severity.className = "texyla-errors__severity";
      severity.textContent = error.severity === "error" ? strings.error : strings.warning;
      const code = document.createElement("code");
      code.className = "texyla-errors__code";
      code.textContent = error.code;
      head.appendChild(severity);
      head.appendChild(code);
      const message = document.createElement("p");
      message.className = "texyla-errors__message";
      message.textContent = error.message;
      item.appendChild(head);
      item.appendChild(message);
      list.appendChild(item);
    }
    root.appendChild(list);
    return root;
  }

  // Texyla/Js/version.ts
  var VERSION = "1.0.1";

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
        this.panel.appendChild(this.sourceDetails(html));
      }
      this.busy = false;
      this.updateButton();
    }
    /** Rozbalovací zobrazení zdrojového HTML náhledu. */
    sourceDetails(html) {
      const details = document.createElement("details");
      details.className = "texyla-preview-source-details";
      const summary = document.createElement("summary");
      summary.className = "texyla-preview-source-label";
      summary.textContent = this.strings.source;
      const pre = document.createElement("pre");
      pre.className = "texyla-preview-source";
      pre.textContent = html;
      details.appendChild(summary);
      details.appendChild(pre);
      return details;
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
  function assetUrl(assetsBase, path, version = null) {
    return withVersion(
      `${assetsBase}/${path.replace(/^\/+/, "")}`,
      version
    );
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
  function messageParams(message) {
    return message.syntax === void 0 ? { ...message.params } : { syntax: message.syntax, ...message.params };
  }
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
      /** Správce dialogů této instance. */
      this.dialogs = null;
      /** Zavření otevřených menu toolbaru (při destroy). */
      this.closeMenus = null;
      /** Tlačítko chyb a jeho odznak. */
      this.errorsButton = null;
      this.errorsBadge = null;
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
      this.language = resolveLanguage(textarea.getAttribute("data-lang"));
      this.languageSwitch = textarea.hasAttribute("data-lang-switch");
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
            "The data-endpoint attribute is missing. The preview will not work.",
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
      const dialogs = new DialogManager(wrapper);
      this.dialogs = dialogs;
      const built = buildToolbar(
        wrapper,
        this.config,
        this.textarea,
        (icon) => iconUrl(this.assetsBase, this.theme, icon, this.assetsVersion),
        dialogs,
        (code, message) => {
          this.addError(code, message, "error", "instance");
        },
        this.language
      );
      wrapper.insertBefore(built.element, this.textarea);
      this.toolbar = built.element;
      this.closeMenus = built.closeMenus;
      this.buildSystemButtons(built.system, dialogs);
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
      this.closeMenus?.();
      this.closeMenus = null;
      this.errorsButton = null;
      this.errorsBadge = null;
      this.dialogs?.close();
      this.dialogs = null;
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
    getLanguage() {
      return this.language;
    }
    /**
     * Přepne jazyk rozhraní. Neznámý jazyk se ignoruje. Toolbar, dialogy
     * a náhled se sestaví znovu, obsah textarey zůstává beze změny.
     */
    setLanguage(language) {
      const requested = language.trim().toLowerCase();
      if (!getAvailableLanguages().includes(requested)) {
        return;
      }
      if (requested === this.language) {
        return;
      }
      this.language = requested;
      if (!this.lifecycle.is("ready")) {
        return;
      }
      this.abortController?.abort();
      this.abortController = null;
      this.requestCounter++;
      this.textarea.hidden = false;
      try {
        this.destroyDom();
        this.buildDom();
      } catch (err) {
        this.cleanupAfterFailedInit();
        this.lifecycle.transitionTo("failed");
        throw err;
      }
    }
    /** Další jazyk v pořadí (pro tlačítko přepnutí). */
    nextLanguage() {
      const languages = getAvailableLanguages();
      const index = languages.indexOf(this.language);
      return languages[(index + 1) % languages.length] ?? this.language;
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
          "The data-endpoint attribute is missing. The preview cannot be updated.",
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
            err.syntax,
            err.params
          );
        }
        for (const w of data.messages.warning) {
          this.addError(
            w.code,
            w.message,
            "warning",
            "texy",
            w.syntax,
            w.params
          );
        }
        if (!data.success) {
          const first = data.messages.error[0];
          preview.setError(
            strings.errorTitle,
            first === void 0 ? strings.unknownError : localizeMessage(
              this.language,
              first.code,
              first.message,
              messageParams(first)
            )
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
          preview.setError(
            strings.errorTitle,
            localizeMessage(this.language, err.code, err.message)
          );
          return;
        }
        this.addError(
          "UNKNOWN_ERROR",
          "Unknown error while updating the preview.",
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
      const translations = getTranslations(this.language);
      return {
        show: translations["preview.show"] ?? "Preview",
        hide: translations["preview.hide"] ?? "Edit",
        loading: translations["preview.loading"] ?? "Loading\u2026",
        empty: translations["preview.empty"] ?? "No content",
        errorTitle: translations["preview.error"] ?? "Preview error",
        missingEndpoint: translations["preview.missingEndpoint"] ?? "The data-endpoint attribute is missing.",
        unknownError: translations["preview.unknownError"] ?? "Unknown error.",
        source: translations["preview.source"] ?? "Source HTML"
      };
    }
    // ── Stavové prvky toolbaru ────────────────────────────────────
    buildSystemButtons(system, dialogs) {
      const translations = getTranslations(this.language);
      const errors = document.createElement("button");
      errors.type = "button";
      errors.className = "texyla-toolbar__btn texyla-toolbar__btn--errors";
      errors.title = translations["errors.title"] ?? "Errors and warnings";
      errors.setAttribute("aria-label", errors.title);
      errors.dataset.action = "errors";
      errors.hidden = true;
      const icon = document.createElement("span");
      icon.className = "texyla-toolbar__glyph";
      icon.setAttribute("aria-hidden", "true");
      icon.textContent = "\u26A0";
      errors.appendChild(icon);
      const badge = document.createElement("span");
      badge.className = "texyla-toolbar__badge";
      badge.hidden = true;
      errors.appendChild(badge);
      errors.addEventListener("click", (event) => {
        event.preventDefault();
        this.showErrors(dialogs);
      });
      const about = document.createElement("button");
      about.type = "button";
      about.className = "texyla-toolbar__btn texyla-toolbar__btn--about";
      about.title = translations["about.title"] ?? "About Texyla";
      about.setAttribute("aria-label", about.title);
      about.dataset.action = "about";
      const logo = document.createElement("img");
      logo.className = "texyla-toolbar__logo";
      logo.src = assetUrl(this.assetsBase, "texyla.png", this.assetsVersion);
      logo.alt = "";
      about.appendChild(logo);
      about.addEventListener("click", (event) => {
        event.preventDefault();
        this.showAbout(dialogs);
      });
      if (this.languageSwitch) {
        const language = document.createElement("button");
        language.type = "button";
        language.className = "texyla-toolbar__btn texyla-toolbar__btn--language";
        language.title = translations["language.switch"] ?? "Change language";
        language.setAttribute("aria-label", language.title);
        language.dataset.action = "language";
        const code = document.createElement("span");
        code.className = "texyla-toolbar__glyph";
        code.textContent = this.language.toUpperCase();
        language.appendChild(code);
        language.addEventListener("click", (event) => {
          event.preventDefault();
          this.setLanguage(this.nextLanguage());
        });
        system.appendChild(language);
      }
      system.appendChild(errors);
      system.appendChild(about);
      this.errorsButton = errors;
      this.errorsBadge = badge;
      this.refreshErrorsButton();
    }
    refreshErrorsButton() {
      const button = this.errorsButton;
      if (button === null) {
        return;
      }
      const count = this.errors.length;
      const translations = getTranslations(this.language);
      const title = translations["errors.title"] ?? "Errors and warnings";
      button.hidden = count === 0;
      button.title = title;
      button.setAttribute(
        "aria-label",
        count === 0 ? title : `${title} (${count})`
      );
      const badge = this.errorsBadge;
      if (badge !== null) {
        badge.textContent = String(count);
        badge.hidden = count === 0;
      }
    }
    showErrors(dialogs) {
      const translations = getTranslations(this.language);
      void dialogs.openContent({
        title: translations["errors.title"] ?? "Errors and warnings",
        content: buildErrorsContent(this.localizedErrors(), {
          empty: translations["errors.empty"] ?? "No errors.",
          error: translations["errors.error"] ?? "Error",
          warning: translations["errors.warning"] ?? "Warning"
        }),
        closeLabel: translations["about.close"] ?? "Close"
      });
    }
    showAbout(dialogs) {
      const translations = getTranslations(this.language);
      const docFiles = [
        ["doc.editor", "doc/cs/editor.md"],
        ["doc.api", "doc/cs/api.md"],
        ["doc.configuration", "doc/cs/configuration.md"],
        ["doc.jsonContract", "doc/cs/json-contract.md"],
        ["doc.security", "doc/cs/security.md"]
      ];
      const docs = docFiles.map(([key, path]) => ({
        label: translations[key] ?? path,
        href: assetUrl(this.assetsBase, path, this.assetsVersion)
      }));
      void dialogs.openContent({
        title: translations["about.title"] ?? "About Texyla",
        content: buildAboutContent({
          strings: {
            version: translations["about.version"] ?? "Version",
            tagline: translations["about.tagline"] ?? "Universal Texy! editor and preview library.",
            docs: translations["about.docs"] ?? "Documentation",
            website: translations["about.website"] ?? "Website"
          },
          version: VERSION,
          logoUrl: assetUrl(this.assetsBase, "texyla.png", this.assetsVersion),
          docs,
          website: "https://texyla.krteczek.cz"
        }),
        closeLabel: translations["about.close"] ?? "Close"
      });
    }
    // ── Chyby a varování ──────────────────────────────────────────
    addError(code, message, severity = "error", source = "instance", syntax, params) {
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
      if (params !== void 0) {
        error.params = params;
      }
      this.errors.push(error);
      this.refreshErrorsButton();
    }
    /** Chyby s textem přeloženým do jazyka editoru (jen pro zobrazení). */
    localizedErrors() {
      return this.errors.map((error) => ({
        ...error,
        message: localizeMessage(
          this.language,
          error.code,
          error.message,
          messageParams(error)
        )
      }));
    }
    getErrors() {
      return Object.freeze([...this.errors]);
    }
    clearErrors() {
      this.errors.length = 0;
      this.refreshErrorsButton();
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
    assertRequiredKeys(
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
      assertRequiredKeys(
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
    assertRequiredKeys(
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
    assertRequiredKeys(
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
  function assertRequiredKeys(value, expected, path) {
    for (const key of expected) {
      if (!Object.prototype.hasOwnProperty.call(value, key)) {
        throw new Error(`${path}: chyb\xED povinn\xE1 vlastnost "${key}".`);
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
            timestamp: Date.now(),
            element: textarea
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
      getGlobalErrors: () => library.getGlobalErrors(),
      clearGlobalErrors: () => library.clearGlobalErrors()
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
