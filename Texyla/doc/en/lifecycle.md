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
5. Termination must release the resources created by the given instance.
6. After termination, it must be possible to initialize the same textarea again.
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
const editor = Texyla.init(textarea, options);
```

### 4.1 Synchronous initialization

`Texyla.init()` is synchronous.

- It returns the instance object only after initialization has completed.
- After it returns, the editor must be ready for use.
- Initialization does not return a `Promise` and does not require `async/await`.
- All JavaScript parts needed for initialization must be loaded before the method is called.
- The configuration and the required data must be available synchronously.

Operations that naturally require communication with the server, such as generating the preview, remain asynchronous.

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

Calling `init()` repeatedly is not a way to change the configuration of an already existing editor.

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

The `Texyla.initAll(root, options)` method initializes the matching editors within the given DOM root.

A failure while initializing one textarea must not stop the processing of other textareas.

The following applies:

- the error is caught at the level of the specific instance,
- initialization of the other textareas continues,
- successfully created instances remain functional,
- the failed textarea remains preserved in its original state,
- errors must not be silently ignored.

The developer must be able to determine which textarea failed and why.

`initAll()` returns the array of created instances and stores errors in `getGlobalErrors()`; each error carries the textarea it concerns in the `element` field.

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
textarea.value = 'Nový obsah';
editor.refreshPreview();
```

Example of changing the value through the instance's public API:

```javascript
editor.setValue('Nový obsah');
editor.refreshPreview();
```

The `setValue(text)` method therefore sets the editor's content, but does not itself trigger a preview update.

The `refreshPreview()` method is an explicit request to generate a new preview.

Normal typing by the user in the editor follows the standard automatic preview update mechanism. This rule concerns programmatic content changes made by the surrounding application or through the public API.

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

The first call performs the complete termination of the instance. Every subsequent call on an already terminated instance ends safely without an exception, warning, or side effects.

On the first termination, the instance must:

1. transition to the `destroying` state,
2. prevent further internal operations from starting,
3. terminate or cancel any in-flight asynchronous operations where possible,
4. remove its own event listeners,
5. remove its own DOM elements,
6. restore the original state of the textarea,
7. release its own resources,
8. remove itself from the registry of active instances,
9. transition to the `destroyed` state.

Terminating one instance must not affect the other editors.

### 9.1 Restoring the original textarea

After termination, the textarea must be returned to its original state.

This means:

- remove the toolbar and all elements created by Texyla,
- remove its own dialogs and preview,
- restore the original textarea attributes,
- restore the original CSS styles and classes that Texyla changed,
- preserve the current text content of the textarea,
- preserve the original DOM element and its identity,
- preserve changes made by the surrounding application that Texyla itself did not make.

While restoring the original state, Texyla must not overwrite changes that the surrounding application made in the meantime and that are not its own.

After the restoration, it must be possible to initialize the same textarea again.

## 10. Terminating multiple instances

The `Texyla.destroyAll()` method attempts to terminate all active instances.

A failure while terminating one instance must not prevent an attempt to terminate the other instances.

Each instance is terminated independently.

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

1. `initAll()` returns an array of created instances; errors from the bulk initialization are collected by `getGlobalErrors()` and cleared by `clearGlobalErrors()`.
2. The `INIT_FAILED` error carries a reference to the specific textarea in the `element` field.
3. Repeated `init()` after a failed initialization retries the initialization; the failed instance is removed from the registry.
4. `destroy()` returns the textarea to its original position and removes only the `data-texyla` attribute that it added itself; it does not change the textarea's classes or styles.

---

**Goal:** The lifecycle must be predictable, safe, and independent of the specific form of the toolbar, dialogs, or theme.
