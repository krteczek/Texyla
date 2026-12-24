# Texyla – editor lifecycle specification

**Version:** 1.0  
**Project:** Texyla  
**Status:** Approved lifecycle rules; only the explicitly stated implementation contracts remain open.

---

## 1. Purpose

This document defines the lifecycle of a single Texyla editor instance.

It establishes:

- how an instance is created,
- how its initialization proceeds,
- when it is ready for use,
- how it behaves during use,
- how it is terminated,
- how its resources are released,
- under what conditions it can be initialized again.

The lifecycle must support multiple independent editors on a single page.

## 2. Basic rules

1. Each textarea can have at most one active Texyla instance.
2. Each instance has its own state and configuration.
3. An instance must not affect other instances.
4. Initialization must not create duplicate DOM elements or event listeners.
5. Termination must release the resources created by the given instance; the exception is the shared theme stylesheet `<link>`, which remains on the page (see 9.1).
6. After termination, it must be possible to initialize the same textarea again, provided it is back in the DOM and meets the initialization prerequisites (see section 4 and 9.1).
7. A failure of one instance must not automatically terminate the other instances.
8. The internal lifecycle state is not part of the public API.

## 3. Internal instance states

An instance uses the following internal states:

| State | Meaning |
|---|---|
| `created` | The instance has been created, but initialization has not started yet. |
| `initializing` | Input validation, configuration checking, and editor preparation are in progress. |
| `ready` | The editor is fully ready for use. |
| `destroying` | The instance is being terminated and its resources released. |
| `destroyed` | The instance has been terminated. |
| `failed` | Initialization ended with an error. |

The states are internal. The surrounding application must not change them directly or use them as part of the public API.

## 4. Initialization

Public method:

```javascript
const editor = Texyla.init(textarea);
// Equivalent, with no additional effect:
// const editor = Texyla.init(textarea, options);
```

The second parameter, `options`, has the type `TexylaOptions`, which is currently an **empty interface**: it has no recognized properties, and an object passed in has no effect on initialization. The editor is configured through the `data-*` attributes on the textarea (in particular `data-texyla-config`), not through `options`. The same applies to `options` in `initAll()` (see section 5).

Initialization prerequisites:

- The first parameter must be an `HTMLTextAreaElement`; `null` or another type throws a `TypeError`.
- The textarea must have a parent element (`parentNode` must not be `null`), because the editor wrapper is inserted before it. A detached textarea without a parent ends initialization with an exception; the surrounding application must insert it into the DOM first.
- The `data-texyla-config` attribute is required and must contain a valid configuration according to the contract (a JSON object with the `allowedSyntax`, `warnings`, `config`, `htmlPolicy`, `urlPolicy`, and `htmlOutput` blocks). A missing attribute, invalid JSON, or an invalid structure throws an exception; no default configuration is silently substituted. If the `data-texyla-toolbar` attribute is present, it must likewise contain valid JSON and a valid toolbar map.
- The `data-endpoint` attribute, by contrast, may be missing (its value is then `null`) and may also be empty: initialization proceeds, the instance reports a `MISSING_ENDPOINT` warning, and only the preview will not work.
- The other attributes (`data-theme`, `data-assets-base`, `data-assets-version`, `data-lang`, `data-lang-switch`, etc.) are read when the instance is created; changing them later does not affect the running instance (see 4.3).

The library script is included on the page exactly once. The first load creates the global `window.Texyla` object and automatically calls `initAll()` (after `DOMContentLoaded`, or immediately if the document has already loaded). **Loading the script a second time throws an error** (`window.Texyla` already exists), does not overwrite the original API, and does not initialize anything again; already created instances remain functional. Without a browser environment (`window`), loading likewise throws an error.

### 4.1 Initialization and external language packs

`Texyla.init()` does not return a `Promise` and does not require
`async/await`. The configuration and the toolbar map are validated
synchronously, so an invalid configuration or map throws directly from
`init()` and no instance is created.

The only asynchronous part of initialization is loading an external
language pack (`data-lang` other than the baked-in `cs`/`en`): `init()`
returns the instance in the `initializing` state and the editor DOM is
built only after the pack has loaded, so the toolbar never appears
half-translated; if loading fails, it is built in English. Only then does
the instance move to the `ready` state. If building the DOM after the pack
load were to fail, the instance is removed from the registry and the error
is recorded in `getGlobalErrors()` as `INIT_FAILED` — no dead instance is
left in the registry. The array returned by `initAll()` is a snapshot: it
may contain an `initializing` instance that later fails and leaves the
registry.

Operations that naturally require communication with the server, such as generating the preview, remain asynchronous as well.

### 4.2 Validation and preparation

Initialization includes in particular:

1. validating the input element,
2. checking whether an instance already exists for the textarea,
3. loading and validating the configuration,
4. obtaining the allowed syntaxes,
5. preparing the instance's internal state,
6. creating the editor's DOM structure,
7. building the toolbar according to the allowed syntax,
8. preparing the dialogs and the preview,
9. applying the selected theme,
10. registering the internal listeners required for the editor to function.

After all mandatory steps have completed successfully, the instance transitions to the `ready` state.

### 4.3 Repeated call

If the `init()` method is called repeatedly on the same textarea, it returns the already existing active instance.

It must not:

- create a second instance,
- add duplicate DOM elements,
- register duplicate listeners,
- automatically change the configuration of the existing instance.

A repeated call also ignores any textarea attributes changed in the meantime (`data-texyla-config`, `data-endpoint`, `data-theme`, `data-lang`, etc.) and any `options` passed in: the configuration is not re-read or revalidated, so it returns the existing instance even if the `data-texyla-config` attribute has meanwhile been removed or corrupted. Calling `init()` repeatedly is therefore not a way to change the configuration of an already existing editor; changed attributes take effect only after `destroy()` and a new initialization.

### 4.4 Initialization failure

If initialization fails:

1. initialization stops,
2. Texyla cleans up all resources that it created during the failed initialization,
3. it removes the created DOM elements and listeners,
4. it cancels the started asynchronous operations where possible,
5. the original textarea and its content remain preserved,
6. the instance transitions to the internal `failed` state,
7. the `init()` method reports the error by throwing an exception (`throw`).

The caller can catch the error using `try/catch`.

Exceptions are used for genuinely erroneous states, not as a common way of controlling program flow.

## 5. Initializing multiple editors

The `Texyla.initAll(root, options)` method initializes the matching editors within the given DOM root; without the `root` parameter, the whole document is searched. The `options` parameter is empty and has no effect, just as in `init()` (see section 4).

`initAll()` searches only the root's descendants (`textarea[data-texyla-config]` inside `root`). **If the root itself is a textarea, it is not initialized**; the surrounding application must initialize it separately by calling `Texyla.init(root)`, or pass its parent.

A failure while initializing one textarea must not stop the processing of other textareas.

The following applies:

- the error is caught at the level of the specific instance,
- initialization of the other textareas continues,
- successfully created instances remain functional,
- the failed textarea remains preserved in its original state,
- errors must not be silently ignored.

The developer must be able to determine which textarea failed and why.

`initAll()` returns an array of instances for the successfully processed textareas — **both newly created and already existing ones** (a repeated initialization returns the existing instance, see 4.3), so the return value is not a list of only new editors. Failed textareas are not in the array; their errors are stored in `getGlobalErrors()` (each carries the textarea it concerns in the `element` field) and are also logged to the console.

## 6. Dynamically added editors

Texyla will not automatically observe DOM changes.

It will not use `MutationObserver` or any other mechanism for automatically finding and initializing newly added textareas.

If the surrounding application dynamically adds a new textarea, it must itself explicitly call:

```javascript
const editor = Texyla.init(textarea);
```

Therefore:

- no automatic DOM observation,
- no automatic initialization of newly added textareas,
- no unnecessary overhead from observing the page,
- full control over initialization remains with the surrounding application.

## 7. Content changes and preview updates

Texyla will not observe changes to the textarea value made by the surrounding application.

It will not observe the entire DOM or install any other mechanisms that would automatically detect changes made outside the editor.

A single uniform rule applies to all programmatic content changes:

- changing `textarea.value` does not by itself refresh the preview,
- calling `editor.setValue(text)` does not by itself refresh the preview,
- the surrounding application must request a preview refresh by explicitly calling `editor.refreshPreview()`.

Example of changing the value directly through the textarea:

```javascript
textarea.value = 'New content';
editor.refreshPreview();
```

Example of changing the value through the instance's public API:

```javascript
editor.setValue('New content');
editor.refreshPreview();
```

The `setValue(text)` method therefore sets the editor's content, but does not itself trigger a preview update.

The `refreshPreview()` method is an explicit request to generate a new preview. It does not change whether the preview is shown; in edit mode it loads the preview into the hidden panel, and subsequently switching to the preview sends the request again.

**Normal typing by the user in the editor does not automatically update the preview either**, and does not send any request to the server. A preview request is sent only:

- when switching from editing to the preview with the preview button, or
- when `editor.refreshPreview()` is called explicitly.

Returning from the preview to editing cancels any in-flight request; switching to the preview again sends a new request with the current content. While the preview is shown, the textarea and the toolbar are hidden, so typing in the editor is not possible.

## 8. Asynchronous operations

The preview and any other requests to the server may run asynchronously.

The following must hold:

- a response always belongs to a specific instance and a specific request,
- a stale response must not overwrite a newer preview,
- a response must not modify the instance's DOM after the instance has been terminated,
- when an instance is terminated, any in-flight requests must be cancelled where possible,
- any errors are passed only to the relevant instance.

For example, `AbortController` can be used to cancel requests.

Each instance manages its requests independently.

### 8.1 Switching the language (`setLanguage`)

`editor.setLanguage(language)` switches the editor's interface language; the value is trimmed and lowercased.

- **An unknown language is silently ignored**: the method ends without an exception or warning, and neither the language nor the DOM changes. Switching to the already set language is likewise without effect.
- Switching to a different known language rebuilds the toolbar, dialogs, and preview. The textarea content is preserved.
- The rebuild **cancels any in-flight preview request and ends preview mode**: the editor returns to edit mode, the shown preview is discarded, and a new one is not loaded automatically. The preview must be requested again by switching to it or by calling `refreshPreview()`.
- If the rebuild fails, the instance's DOM is cleaned up, but **the original rebuild error never reaches the caller**: it is masked by an invalid state-transition error (`ready → failed`), or by an error from the cleanup itself. The language has already been switched by then (`getLanguage()` returns the new language), and the instance remains in the registry, so a repeated `init()` on the same textarea returns this non-functional instance instead of retrying. The remedy is `editor.destroy()` followed by a new initialization.

## 9. Terminating an instance

Termination can be triggered by:

```javascript
editor.destroy();
```

or:

```javascript
Texyla.destroy(textarea);
```

Termination must be idempotent.

The first call performs the complete termination of the instance. Every subsequent call on an already terminated instance ends safely without an exception, warning, or side effects. The same applies to `Texyla.destroy(textarea)` when no instance exists for the textarea: it is a silent no-op.

The first termination can, however, throw an exception: if cleaning up the DOM fails, the instance still transitions to the `destroyed` state and removes itself from the registry, and only then is the cleanup error passed to the caller. Further `destroy()` calls then end silently.

On the first termination, the instance must:

1. transition to the `destroying` state,
2. prevent further internal operations from starting,
3. terminate or cancel any in-flight asynchronous operations where possible,
4. remove its own event listeners,
5. remove its own DOM elements,
6. return the textarea from the wrapper according to the rules in 9.1,
7. release its own resources,
8. remove itself from the registry of active instances,
9. transition to the `destroyed` state.

Terminating one instance must not affect the other editors.

### 9.1 Restoring the original textarea

After termination, the toolbar, dialogs, preview, and wrapper are removed and the textarea is taken out of the wrapper. Restoring the original state has, however, these exact boundaries:

- Only the `data-texyla` marker is removed, and only if Texyla added it itself. A marker that was already on the textarea before initialization (e.g. from PHP) remains.
- The `hidden` property is restored only if the preview was shown at the moment of `destroy()`: it is set to the value captured when the instance was created, overwriting even a change the surrounding application made in the meantime. If the preview was not shown, `destroy()` does not touch `hidden`.
- Other attributes, classes, and styles of the textarea are not restored. Texyla does not change the textarea's classes or styles, so changes made by the surrounding application (including `data-texyla-config` and other `data-*` attributes) remain after termination.
- The theme stylesheet `<link>` that Texyla inserted into the document head is not removed; it is shared and deduplicated among instances and remains even after `destroyAll()`.
- The current text content of the textarea, its DOM element, and its identity are preserved.
- The textarea's position: if the textarea is inside the wrapper and the wrapper has a parent, the textarea is inserted before the wrapper, that is, where the wrapper currently is — if the surrounding application moved the wrapper, the textarea returns to its new location, not necessarily the original one.
- **If the surrounding application removed the wrapper from the document**, the textarea is merely taken out of it and remains detached outside the document; it is not returned to its original place. Before initializing it again, the surrounding application must reinsert it into the DOM itself (see the prerequisites in section 4). If the surrounding application moved the textarea itself out of the wrapper, `destroy()` does not move it anywhere.

After the restoration, it must be possible to initialize the same textarea again, provided it is inserted in the DOM and has a valid configuration.

### 9.2 Methods after termination

A reference to a terminated instance can still be held; its methods behave as follows:

- `destroy()` is a silent no-op (see section 9).
- `refreshPreview()` is a silent no-op: it sends no request and reports no error.
- `getValue()`, `setValue(text)`, `focus()`, and `getElement()` keep working directly with the textarea.
- `getErrors()`, `clearErrors()`, and `addError(...)` keep working with the instance's retained error list, only without any UI.
- `getLanguage()` returns the last set language. `setLanguage()` with a known language changes only the stored language value, without rebuilding the DOM and without an error; an unknown language is silently ignored as usual.
- `Texyla.getInstance(textarea)` returns `null` after termination, and a new `Texyla.init(textarea)` creates a new instance that re-reads the textarea's attributes.

## 10. Terminating multiple instances

The `Texyla.destroyAll()` method attempts to terminate all active instances.

A failure while terminating one instance must not prevent an attempt to terminate the other instances. `destroyAll()` catches such an error, logs it to the console (`console.error`), and continues with the next instance; it does not itself throw because of one instance's error, and it does not store the errors in `getGlobalErrors()`.

Each instance is terminated independently. The shared theme `<link>` remains even after `destroyAll()` (see 9.1).

## 11. Isolation of errors and asynchronous operations

A failure of one instance must not terminate or damage other instances.

This applies to:

- initialization,
- normal operation,
- communication with the endpoint,
- preview updates,
- instance termination.

A late asynchronous response must not change the DOM of a terminated instance or overwrite a newer preview result.

## 12. Status of open points

1. `initAll()` returns an array of instances for the successfully processed textareas, including already existing ones; errors from the bulk initialization are collected by `getGlobalErrors()` and cleared by `clearGlobalErrors()`.
2. The `INIT_FAILED` error carries a reference to the specific textarea in the `element` field.
3. Repeated `init()` after a failed initialization retries the initialization; the failed instance is removed from the registry. The exception is a failed rebuild during `setLanguage()`, after which the instance remains in the registry (see 8.1).
4. `destroy()` removes only the `data-texyla` marker that it added itself and restores `hidden` only when the preview is shown; it does not change the textarea's classes, styles, or other attributes, leaves the theme `<link>` on the page, and, if the wrapper was removed by the surrounding application, leaves the textarea detached outside the document (see 9.1).

---

**Goal:** The lifecycle must be predictable, safe, and independent of the specific form of the toolbar, dialogs, or theme.
