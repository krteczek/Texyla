# JSON contract (version 1)

Communication between the JavaScript part of Texyla and the PHP Endpoint takes place via JSON.

## Request (JS → PHP)

```json
{
    "version": 1,
    "text": "Current textarea content",
    "texyConfig": {
        "allowedSyntax": ["phrase/strong", "phrase/em"],
        "config": {},
        "htmlPolicy": {}
    }
}
```

| Field | Type | Meaning |
|---|---|---|
| `version` | `int` | Contract version. Currently `1`. It must be the integer `1`; `"1"`, `1.0`, and `true` are not accepted. |
| `text` | `string` | Source text from the textarea. If `text` is missing or empty, it is treated as an empty string. `null` is an error. |
| `texyConfig` | `object` | Texy configuration for the specific editor (see `configuration.md`). It must be a JSON object. |

**Note:** `texyConfig` corresponds to the configuration passed to a specific editor instance via `data-texyla-config` (the output of `Config::toJson()`). Each editor can have its own configuration.

**Note:** `warnings` are not part of the request — they are only output from `Config::extract()` for editor initialization.

**Note:** Extra top-level fields of the request are silently ignored.

**Errors:** A missing `texyConfig`, invalid JSON, an invalid basic request format, or an unsupported contract version mean HTTP 400. Missing `text` is not an error by itself (it is treated as an empty string). An explicit `text: null` is an error (HTTP 400).

`texyConfig` must be an object: `[]`, `null`, a string, or a missing field are rejected with HTTP 400, the `INVALID_REQUEST` code, and `params.reason` equal to `texy_config_not_object`. Nested `"config": []` and `"htmlPolicy": []`, by contrast, are accepted as an empty object.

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
- `params` is **optional** and holds the variable parts of the message (strings or numbers). It is absent when the message has no variable part. Clients substitute the values for `{name}` in the translation. The `reason` item distinguishes variants of the same code; for example `INVALID_TEXY_CONFIG_VALUE` has `reason` set to `boolean`, `string`, `locale`, `max_length` or `range`.

Parameters of individual codes:

| Code | `params` |
|---|---|
| `INVALID_REQUEST` | `reason`: `empty_body`, `not_object`, `text_not_string`, or `texy_config_not_object` |
| `UNKNOWN_CONFIG_OPTION`, `UNKNOWN_TEXY_CONFIG_OPTION`, `UNKNOWN_HTML_POLICY_OPTION` | `option` — the name of the unknown key |
| `UNKNOWN_SYNTAX`, `SERVER_RESTRICTED_SYNTAX` | `syntax` — the syntax name |
| `INVALID_TEXY_CONFIG_VALUE` | `reason` (`boolean`, `string`, `locale`, `max_length`, `range`); depending on the variant also `option`, for `locale` the `locales` list, for `max_length` the `max` value, for `range` the `min` and `max` values |
| `INVALID_HTML_POLICY_VALUE` | `reason`: `allowed_tags` or `bool_or_array` (the latter also with `option`) |
| `INVALID_HTML_POLICY_TAG`, `INVALID_HTML_POLICY_TAG_VALUE`, `INVALID_HTML_POLICY_ATTRIBUTE` | `tag` — the tag name |
| `INVALID_HTML_POLICY_ITEM` | `path` — the path to the item, e.g. `htmlPolicy.allowedClasses` |
| `SERVER_FORCED_CONFIG`, `SERVER_RESTRICTED_HTML_POLICY` | `option` — the key name |

Other codes have no `params`.

### Successful processing – HTTP 200

```json
{
    "version": 1,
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
    "version": 1,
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
    "version": 1,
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
| `version` | `int` | Contract version (always `1`). |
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
| 413 | Content Too Large | The limit for the entire HTTP request or the limit for text length was exceeded. The text is not truncated; the request is rejected and HTML is `null`. |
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

**Note:** Empty text (even whitespace only) **skips configuration validation** — `Config::apply()` is not called. Before that, however, all other checks run: the security constants, the method, the Content-Type, the limits, request parsing, and loading the server ceiling. Whitespace longer than the text-length limit therefore ends with HTTP 413, and a broken ceiling file with HTTP 500, even for empty text.

## Exceeding limits

The Endpoint uses two independent limits:

- `TEXYLA_MAX_REQUEST_SIZE` limits the size of the entire HTTP body in bytes, i.e. the JSON including the text and configuration.
- `TEXYLA_MAX_INPUT_LENGTH` limits the length of the text itself in Unicode code points (not graphemes).

If either limit is exceeded, the request is rejected with HTTP 413. Text is never silently truncated and Texy is not run.

## Error codes

Codes are machine-readable message identifiers. The specific list may be extended.

### Request errors (HTTP 400)

| Code | Meaning |
|---|---|
| `INVALID_REQUEST` | A required part of the basic request is missing or has an incorrect type. The variant is given by `params.reason`: `empty_body`, `not_object`, `text_not_string`, `texy_config_not_object`. |
| `INVALID_JSON` | The request body is not valid JSON. |
| `UNSUPPORTED_VERSION` | Unsupported or missing contract version. The version must be the integer `1`. |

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
| `INPUT_TOO_LARGE` | The text exceeded the allowed length. |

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

### Configuration and server-ceiling warnings (HTTP 200)

These codes go into `messages.warning`. Warnings alone do not change the status — the response has HTTP 200 unless an error from the previous section also occurred.

| Code | Meaning |
|---|---|
| `UNKNOWN_CONFIG_OPTION` | Unknown top-level configuration key; ignored. |
| `UNKNOWN_TEXY_CONFIG_OPTION` | Unknown key in `config`; ignored. |
| `UNKNOWN_HTML_POLICY_OPTION` | Unknown key in `htmlPolicy`; ignored. |
| `UNKNOWN_SYNTAX` | Unknown syntax in `allowedSyntax`; ignored. |
| `SERVER_RESTRICTED_SYNTAX` | The syntax was removed by the server ceiling. |
| `SERVER_RESTRICTED_HTML_POLICY` | The HTML policy was narrowed by the server ceiling. |
| `SERVER_FORCED_CONFIG` | The client's `config` value was overridden by the server ceiling. Issued only when the client sent the key and the value differed; an omitted key is enforced silently. |

### Internal errors (HTTP 500)

| Code | Meaning |
|---|---|
| `INTERNAL_ERROR` | Unexpected internal Endpoint error, including a missing or invalid security configuration and a broken server ceiling. |

**Note:** Messages intended for the client must not contain internal details, exception text, server paths, or a stack trace.

## Versioning

- Both the request and the response contain the `version` field.
- The current contract version is `1`.
- The version is incremented on an incompatible change to the contract.
- An unsupported request version is rejected with HTTP 400 and the `UNSUPPORTED_VERSION` code.
