/* Texyla — nová JavaScriptová část. Build: 2026-11-30T23:07:06.049Z */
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

  // Texyla/Js/instance.ts
  var Instance = class {
    constructor(textarea, config, options) {
      this.textarea = textarea;
      this.config = config;
      this.options = options;
      this.lifecycle = new Lifecycle();
    }
    /** Synchronní inicializace — volá se z knihovny, ne přímo. */
    init() {
      this.lifecycle.transitionTo("initializing");
      try {
        this.lifecycle.transitionTo("ready");
      } catch (err) {
        this.cleanupAfterFailedInit();
        this.lifecycle.transitionTo("failed");
        throw err;
      }
    }
    /** Ukončení instance. Idempotentní. */
    destroy() {
      if (this.lifecycle.is("destroyed") || this.lifecycle.is("destroying")) {
        return;
      }
      this.lifecycle.transitionTo("destroying");
      try {
        this.lifecycle.transitionTo("destroyed");
      } catch (err) {
        this.lifecycle.transitionTo("destroyed");
        throw err;
      }
    }
    /** Úklid po neúspěšné inicializaci. */
    cleanupAfterFailedInit() {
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
    }
    getElement() {
      return this.textarea;
    }
  };

  // Texyla/Js/config.ts
  function readConfigFromTextarea(textarea) {
    const raw = textarea.getAttribute("data-texyla-config");
    if (!raw) {
      return { allowedSyntax: [] };
    }
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new Error("Neplatn\xFD JSON v data-texyla-config.");
    }
    if (!isObject(parsed)) {
      throw new Error("Konfigurace v data-texyla-config mus\xED b\xFDt objekt.");
    }
    const allowedSyntax = Array.isArray(parsed.allowedSyntax) ? parsed.allowedSyntax : [];
    return {
      ...parsed,
      allowedSyntax
    };
  }
  function isObject(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value);
  }

  // Texyla/Js/library.ts
  var Library = class {
    constructor() {
      this.instancesByTextarea = /* @__PURE__ */ new WeakMap();
      this.instances = [];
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
      const instance = new Instance(textarea, config, options);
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
      this.instancesByTextarea.delete(textarea);
      const idx = this.instances.indexOf(instance);
      if (idx !== -1) this.instances.splice(idx, 1);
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
  };

  // Texyla/Js/index.ts
  var VERSION = "0.1.0";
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
      destroyAll: () => library.destroyAll()
    };
    window.Texyla = api;
  }
  install();
  return __toCommonJS(index_exports);
})();
//# sourceMappingURL=texyla.js.map
