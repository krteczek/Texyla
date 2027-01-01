# JSON contract (version 2)

Communication between the JavaScript part of Texyla and the PHP Endpoint takes place via JSON.

## Request (JS → PHP)

```json
{
    "version": 2,
    "text": "Current textarea content",
    "texyConfig": {
        "allowedSyntax": ["phrase/strong", "phrase/em"],
        "config": {},
        "htmlPolicy": {},
        "urlPolicy": { "linkSchemes": [], "imageSchemes": [] },
        "htmlOutput": {}
    }
}
```

| Field | Type | Meaning |
|---|---|---|
| `version` | `int` | Contract version. Currently `2`. It must be the integer `2`; `"2"`, `2.0`, and `true` are not accepted. |
| `text` | `string` | Source text from the textarea. If `text` is missing or empty, it is treated as an empty string. `null` is an error. |
| `texyConfig` | `object` | Texy configuration for the specific editor (see `configuration.md`). It must be a JSON object. |

**Note:** `texyConfig` corresponds to the configuration passed to a specific editor instance via `data-texyla-config` (the output of `Config::toJson()`). Each editor can have its own configuration.

**Note:** `warnings` are not part of the request — they are only output from `Config::extract()` for editor initialization. The byte-counter limit (`data-texyla-max-bytes`) is not sent either; it is purely client-side (see [Editor](editor.md)). Nor is the emoticon map part of the request: the `config.emoticons` key is not transferred and the endpoint takes the map from the server file `texyla-emoticons.json` (see [Configuration](configuration.md)), so the client cannot influence it.

**Note:** Extra top-level fields of the request are silently ignored.

**Errors:** A missing `texyConfig`, invalid JSON, an invalid basic request format, or an unsupported contract version mean HTTP 400. Missing `text` is not an error by itself (it is treated as an empty string). An explicit `text: null` is an error (HTTP 400).

`texyConfig` must be an object: `[]`, `null`, a string, or a missing field are rejected with HTTP 400, the `INVALID_REQUEST` code, and `params.reason` equal to `texy_config_not_object`. The main blocks `"config"`, `"htmlPolicy"`, `"urlPolicy"`, and `"htmlOutput"` must be objects too: an empty `[]` is rejected for them, as in JS (HTTP 422), while an empty object `{}` is valid.

**Content-Type:** The request must have `Content-Type: application/json; charset=utf-8` (exactly). A different Content-Type → HTTP 415.

**Method:** `POST` only. A different method → HTTP 405.

The endpoint's security constants are checked before the method and the Content-Type; a missing or invalid constant means HTTP 500 even for a request that would otherwise end with 405 or 415 (see `security.md`).

## Response (PHP → JS)

Every Endpoint response uses a common message structure:

```json
{
    "error": [],
    "warning": []
}
```

In a complete response, this structure is in the `messages` field. Each message contains a code and text intended for further processing or display:

```json
{
    "code": "UNKNOWN_SYNTAX",
    "message": "Unknown syntax \"blog/mention\" was ignored.",
    "params": { "syntax": "blog/mention" }
}
```

- `code` is a stable message identifier. Clients translate the message by it.
- `message` is an English fallback text shown when the client has no translation.
- `params` is **optional** and holds the variable parts of the message (strings or numbers). It is absent when the message has no variable part. Clients substitute the values for `{name}` in the translation. The `reason` item distinguishes variants of the same code; for example `INVALID_TEXY_CONFIG_VALUE` has `reason` set to `boolean`, `string`, `locale`, `max_length`, `range`, `enum`, `locales`, `locales_locale`, or `map`.

Parameters of individual codes:

| Code | `params` |
|---|---|
| `INVALID_REQUEST` | `reason`: `empty_body`, `not_object`, `text_not_string`, or `texy_config_not_object` |
| `UNKNOWN_CONFIG_OPTION`, `UNKNOWN_TEXY_CONFIG_OPTION`, `UNKNOWN_HTML_POLICY_OPTION`, `UNKNOWN_URL_POLICY_OPTION`, `UNKNOWN_HTML_OUTPUT_OPTION` | `option` — the name of the unknown key (a path for nested maps, for example `phraseTags.foo`) |
| `UNKNOWN_SYNTAX`, `SERVER_RESTRICTED_SYNTAX` | `syntax` — the syntax name |
| `INVALID_TEXY_CONFIG_VALUE` | `reason` (`boolean`, `string`, `locale`, `max_length`, `range`, `enum`, `locales`, `locales_locale`, `map`); depending on the variant also `option`, for `locale` the `locales` list, for `max_length` the `max` value, for `range` the `min` and `max` values, for `enum` the `values` list |
| `INVALID_URL_POLICY_VALUE` | Invalid value in `urlPolicy` (not a list of strings, or a scheme outside the `url-schemes.json` registry). `params.reason` is `scheme_list`. |
| `INVALID_HTML_OUTPUT_VALUE` | `reason` (`boolean`, `integer`, `range`, `tag`, `list`, `map`, `nullable_string`) and `option`; for `range` also `min` and `max` |
| `INVALID_HTML_POLICY_VALUE` | `reason`: `allowed_tags` or `bool_or_array` (the latter also with `option`) |
| `INVALID_HTML_POLICY_TAG`, `INVALID_HTML_POLICY_TAG_VALUE`, `INVALID_HTML_POLICY_ATTRIBUTE` | `tag` — the tag name |
| `INVALID_HTML_POLICY_ITEM` | `path` — the path to the item, e.g. `htmlPolicy.allowedClasses` |
| `SERVER_FORCED_CONFIG`, `SERVER_RESTRICTED_HTML_POLICY`, `SERVER_RESTRICTED_URL_POLICY` | `option` — the key name |

Other codes have no `params`.

### Successful processing – HTTP 200

```json
{
    "version": 2,
    "success": true,
    "html": "<p>Resulting HTML</p>",
    "messages": {
        "error": [],
        "warning": []
    }
}
```

Warnings alone (`messages.warning`) do not change the status: a response with only warnings has HTTP 200. HTTP 422 arises only when `messages.error` is non-empty.

### Processing with configuration errors – HTTP 422

```json
{
    "version": 2,
    "success": true,
    "html": "<p>Resulting HTML</p>",
    "messages": {
        "error": [
            {
                "code": "INVALID_TEXY_CONFIG_VALUE",
                "message": "config.headingTop must be an integer between 1 and 6.",
                "params": { "reason": "range", "option": "headingTop", "min": 1, "max": 6 }
            }
        ],
        "warning": []
    }
}
```

**HTTP 422** means the request contained an invalid or unsupported part of the configuration. Invalid items are discarded, valid items are applied, and text processing continues. If no usable item remains, a safe default configuration is used. HTML can therefore be available even with HTTP 422.

### Request or processing error

```json
{
    "version": 2,
    "success": false,
    "html": null,
    "messages": {
        "error": [
            {
                "code": "INVALID_JSON",
                "message": "Invalid JSON."
            }
        ],
        "warning": []
    }
}
```

When an error prevents HTML from being created, `success` is set to `false` and `html` to `null`. The response may contain messages accumulated before the error occurred.

### Meaning of response fields

| Field | Type | Meaning |
|---|---|---|
| `version` | `int` | Contract version (always `2`). |
| `success` | `bool` | `true` if text processing was completed and HTML is available; `false` if it was not completed. |
| `html` | `string \| null` | Resulting HTML (or `null` on error). |
| `messages.error` | `array` | List of error messages in the form `{code, message}` or `{code, message, params}`. |
| `messages.warning` | `array` | List of warnings in the form `{code, message}` or `{code, message, params}`. |

**Note:** The `success` field describes the result of text processing, not the HTTP status itself. A response with HTTP 422 can therefore have `success: true` if HTML was successfully created.

## HTTP status codes

| HTTP | Meaning | Behavior |
|---|---|---|
| 200 | OK | Both the request and the configuration are processed. HTML is available. Warnings alone do not change the status. |
| 400 | Bad Request | Invalid JSON, an invalid basic request, missing configuration, an unsupported version, `null` in `text`, or a Texy error. No further processing takes place. |
| 405 | Method Not Allowed | A method other than POST. |
| 413 | Content Too Large | The limit for the entire HTTP body size, or for the rendered HTML size (4 MiB), was exceeded. The text is not truncated; the request is rejected and HTML is `null`. |
| 415 | Unsupported Media Type | A Content-Type other than `application/json; charset=utf-8`. |
| 422 | Unprocessable Content | Some configuration items are invalid. Invalid items are discarded, processing continues, and HTML may be available. |
| 500 | Internal Server Error | Unexpected internal error, including a missing or invalid security configuration and a broken server ceiling. HTML is `null`; the client does not receive internal details or an exception trace. |

## Response headers

The Endpoint sends these headers:

| Header | Value |
|---|---|
| `Content-Type` | `application/json; charset=utf-8` |
| `X-Content-Type-Options` | `nosniff` |
| `Cache-Control` | `no-store` |

## Empty text

Empty or missing `text` is treated as an empty string. In that case, the Endpoint **does not run Texy** and returns HTTP 200, `success: true`, and `html: ""`.

**Note:** Empty text (even whitespace only) **skips configuration validation** — `Config::apply()` is not called. Before that, however, all other checks run: the security constants, the method, the Content-Type, the limits, request parsing, and loading the server ceiling and the emoticon map. Whitespace that does not fit in the request-body limit therefore ends with HTTP 413, and a broken ceiling or emoticons file with HTTP 500, even for empty text.

## Exceeding the limit

The Endpoint has two size limits. `TEXYLA_MAX_REQUEST_SIZE` limits the size of the entire HTTP body in bytes, i.e. the JSON including the text and configuration; the generated endpoint defines it as 80 KiB = 81920 B and the text and the configuration must both fit in it. The rendered HTML has a fixed 4 MiB ceiling (`Endpoint::MAX_OUTPUT_BYTES`): configuration Texy repeats into the output (for example `linkBaseUrl` in front of every relative link, itself limited to 512 B) cannot turn a request at the body cap into an unbounded response. The client reads the response in chunks under its own 9 MiB ceiling (the whole JSON body; escaping can double the HTML size inside JSON) and cancels the download once it is crossed. The `messages` field is capped: identical messages are deduplicated and at most 100 distinct messages of each kind (error, warning) are sent; only past that ceiling is the rest replaced by one `MESSAGES_TRUNCATED` message with the omitted count in `params.omitted`. Deduplication alone does not produce a `MESSAGES_TRUNCATED` message.

There is no separate text-length limit. The former `TEXYLA_MAX_INPUT_LENGTH` constant is not used since contract version 2: the endpoint neither requires nor reads it, and the `INPUT_TOO_LARGE` code no longer occurs. An older generated endpoint that still defines the constant keeps working unchanged – the extra definition is harmless and can be removed. The limit that matters to the user (the application's database field size) belongs on the textarea as `data-texyla-max-bytes` for the editor's byte counter; it is not sent to the endpoint and the endpoint does not enforce it (see [Editor](editor.md)).

If the body limit is exceeded, the request is rejected with HTTP 413 and Texy is not run. If the output limit is exceeded, the request is likewise rejected with HTTP 413 and the `OUTPUT_TOO_LARGE` code, with HTML `null`. Text is never silently truncated.

## Error codes

Codes are machine-readable message identifiers. The specific list may be extended.

### Request errors (HTTP 400)

| Code | Meaning |
|---|---|
| `INVALID_REQUEST` | A required part of the basic request is missing or has an incorrect type. The variant is given by `params.reason`: `empty_body`, `not_object`, `text_not_string`, `texy_config_not_object`. |
| `INVALID_JSON` | The request body is not valid JSON. |
| `UNSUPPORTED_VERSION` | Unsupported or missing contract version. The version must be the integer `2`. |

### Method and Content-Type errors (HTTP 405, 415)

| Code | Meaning |
|---|---|
| `METHOD_NOT_ALLOWED` | A method other than POST. |
| `UNSUPPORTED_MEDIA_TYPE` | A Content-Type other than `application/json; charset=utf-8`. |

### Texy errors (HTTP 400)

| Code | Meaning |
|---|---|
| `TEXY_INVALID_INPUT` | Texy rejected the input (e.g. invalid UTF-8). |
| `TEXY_ERROR` | General error during Texy processing. |

**Note:** The client receives a **generic message** (`Invalid input text.` / `Text processing failed.`), not the internal exception detail. The detail is logged via `error_log()` (if `TEXYLA_LOG_ERRORS` is `true`). Ordinary request rejections (400, 405, 413, 415) are not logged.

### Limit errors (HTTP 413)

| Code | Meaning |
|---|---|
| `REQUEST_TOO_LARGE` | The entire HTTP body exceeded the allowed size. |
| `OUTPUT_TOO_LARGE` | The rendered HTML exceeded the 4 MiB ceiling; `params.max` carries the limit in bytes. |

### Configuration errors (HTTP 422)

These codes go into `messages.error`; the response has HTTP 422 and HTML may be available.

| Code | Meaning |
|---|---|
| `INVALID_ALLOWED_SYNTAX` | `allowedSyntax` is not an array. |
| `INVALID_ALLOWED_SYNTAX_ITEM` | `allowedSyntax` contains a non-string. |
| `INVALID_TEXY_CONFIG` | `config` is not an object. |
| `INVALID_TEXY_CONFIG_VALUE` | Invalid value in `config` (e.g. `headingTop` outside 1–6). |
| `INVALID_HTML_POLICY` | `htmlPolicy` is not an object. |
| `INVALID_HTML_POLICY_VALUE` | Invalid value in `htmlPolicy`. |
| `INVALID_HTML_POLICY_TAG` | Invalid key in `allowedTags`. |
| `INVALID_HTML_POLICY_TAG_VALUE` | Invalid value in `allowedTags`. |
| `INVALID_HTML_POLICY_ATTRIBUTE` | Invalid attribute in `allowedTags`. |
| `INVALID_HTML_POLICY_ITEM` | Invalid item in `allowedClasses`/`allowedStyles`. |
| `INVALID_URL_POLICY` | `urlPolicy` is not an object. |
| `INVALID_URL_POLICY_VALUE` | Invalid value in `urlPolicy` (not a list of strings, or a scheme outside the `url-schemes.json` registry). `params.reason` is `scheme_list`. |
| `INVALID_HTML_OUTPUT` | `htmlOutput` is not an object. |
| `INVALID_HTML_OUTPUT_VALUE` | Invalid value in `htmlOutput` (e.g. negative `baseIndent` or an invalid tag name). |

### Configuration and server-ceiling warnings (HTTP 200)

These codes go into `messages.warning`. Warnings alone do not change the status — the response has HTTP 200 unless an error from the previous section also occurred.

| Code | Meaning |
|---|---|
| `UNKNOWN_CONFIG_OPTION` | Unknown top-level configuration key; ignored. |
| `UNKNOWN_TEXY_CONFIG_OPTION` | Unknown key in `config`; ignored. |
| `UNKNOWN_HTML_POLICY_OPTION` | Unknown key in `htmlPolicy`; ignored. |
| `UNKNOWN_URL_POLICY_OPTION` | Unknown key in `urlPolicy`; ignored. |
| `UNKNOWN_HTML_OUTPUT_OPTION` | Unknown key in `htmlOutput` or in its maps (`phraseTags`, the class maps); ignored. A client-sent `imageBasePath` is such an unknown key – it is never applied. |
| `UNKNOWN_SYNTAX` | Unknown syntax in `allowedSyntax`; ignored. |
| `SERVER_RESTRICTED_SYNTAX` | The syntax was removed by the server ceiling. |
| `SERVER_RESTRICTED_HTML_POLICY` | The HTML policy was narrowed by the server ceiling. |
| `SERVER_RESTRICTED_URL_POLICY` | A scheme was removed from a `urlPolicy` list by the server ceiling. |
| `SERVER_FORCED_CONFIG` | The client's `config` value was overridden by the server ceiling. Issued only when the client sent the key and the value differed; an omitted key is enforced silently. |

### Internal errors (HTTP 500)

| Code | Meaning |
|---|---|
| `INTERNAL_ERROR` | Unexpected internal Endpoint error, including a missing or invalid security configuration, a broken server ceiling, and an invalid emoticons file. |

**Note:** Messages intended for the client must not contain internal details, exception text, server paths, or a stack trace.

## Versioning

- Both the request and the response contain the `version` field.
- The current contract version is `2`. Version 2 brought the complete configuration transfer (new `config` keys, the `urlPolicy` and `htmlOutput` blocks) and removed the separate text-length limit.
- The version is incremented on an incompatible change to the contract.
- An unsupported request version is rejected with HTTP 400 and the `UNSUPPORTED_VERSION` code. The client likewise rejects a response with a version it does not support.
- The JavaScript and the endpoint must therefore be the same version: old JS sends version 1, which the new endpoint rejects, and new JS sends version 2, which the old endpoint rejects. The `vendor/bin/texyla publish` command updates both together; it will not overwrite a modified endpoint, though, and saves the new version next to it as `*.new`, so you must merge it manually (see [Publishing](publish.md)).
