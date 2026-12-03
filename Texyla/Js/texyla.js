/* Texyla — nová JavaScriptová část. Build: 2026-12-02T23:55:31.908Z */
"use strict";
var __texyla_bundle__ = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // Texyla/Js/index.ts
  var index_exports = {};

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
    if (!response.ok) {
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
    if (!Array.isArray(v.errors)) return false;
    if (!Array.isArray(v.warnings)) return false;
    for (const err of v.errors) {
      if (typeof err !== "object" || err === null) return false;
      if (typeof err.code !== "string") return false;
      if (typeof err.message !== "string") return false;
    }
    for (const w of v.warnings) {
      if (typeof w !== "object" || w === null) return false;
      if (typeof w.code !== "string") return false;
      if (typeof w.message !== "string") return false;
    }
    return true;
  }

  // Texyla/Js/instance.ts
  var Instance = class {
    constructor(textarea, config, options, onDestroyed) {
      this.errors = [];
      this.abortController = null;
      this.requestCounter = 0;
      this.textarea = textarea;
      this.config = config;
      this.options = options;
      this.lifecycle = new Lifecycle();
      this.onDestroyed = onDestroyed;
      this.endpoint = textarea.getAttribute("data-endpoint");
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
        if (this.endpoint === null || this.endpoint === "") {
          this.addError(
            "MISSING_ENDPOINT",
            "Chyb\xED atribut data-endpoint. N\xE1hled nebude fungovat.",
            "warning",
            "instance"
          );
        }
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
    refreshPreview() {
      if (this.endpoint === null || this.endpoint === "") {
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
      requestPreview(
        this.endpoint,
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
        if (requestId !== this.requestCounter) return;
        if (!data.success) {
          for (const err of data.errors) {
            this.addError(err.code, err.message, "error", "endpoint");
          }
          return;
        }
        for (const w of data.warnings) {
          this.addError(
            w.code,
            w.message,
            "warning",
            "texy",
            w.syntax
          );
        }
      }).catch((err) => {
        if (requestId !== this.requestCounter) return;
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        if (err instanceof EndpointClientError) {
          const source = err.code === "ENDPOINT_HTTP_ERROR" || err.code === "ENDPOINT_INVALID_JSON" || err.code === "ENDPOINT_INVALID_CONTRACT" || err.code === "ENDPOINT_NETWORK_ERROR" ? "endpoint" : "instance";
          this.addError(err.code, err.message, "error", source);
          return;
        }
        this.addError(
          "UNKNOWN_ERROR",
          "Nezn\xE1m\xE1 chyba p\u0159i aktualizaci n\xE1hledu.",
          "error",
          "instance"
        );
      });
    }
    getElement() {
      return this.textarea;
    }
    // ── Chyby a varování ──────────────────────────────────────────
    addError(code, message, severity = "error", source = "instance", syntax) {
      const error = {
        code,
        message,
        severity,
        source,
        // ← musí tam být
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
    if (!isObject(parsed)) {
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
      if (!isObject(item)) {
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
    if (!isObject(value)) {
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
    if (!isObject(value)) {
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
    if (!isObject(value)) {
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
  function isObject(value) {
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
  }
  install();
  return __toCommonJS(index_exports);
})();
//# sourceMappingURL=texyla.js.map
