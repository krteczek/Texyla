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
| `version` | `int` | Contract version. Currently `1`. |
| `text` | `string` | Source text from the textarea. If `text` is missing or empty, it is treated as an empty string. `null` is an error. |
| `texyConfig` | `object` | Texy configuration for the specific editor (see `configuration.md`). |

**Note:** `texyConfig` corresponds to the configuration passed to a specific editor instance via `data-texyla-config` (the output of `Config::toJson()`). Each editor can have its own configuration.

**Note:** `warnings` are not part of the request — they are only output from `Config::extract()` for editor initialization.

**Errors:** A missing `texyConfig`, invalid JSON, an invalid basic request format, or an unsupported contract version mean HTTP 400. Missing `text` is not an error by itself (it is treated as an empty string). An explicit `text: null` is an error (HTTP 400).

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
                "message": "config.headingTop must be an integer between 1 and 6."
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
                "message": "The request does not contain valid JSON."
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
| 200 | OK | Both the request and the configuration are processed. HTML is available. |
| 400 | Bad Request | Invalid JSON, an invalid basic request, missing configuration, an unsupported version, `null` in `text`, or a Texy error. No further processing takes place. |
| 413 | Content Too Large | The limit for the entire HTTP request or the limit for text length was exceeded. The text is not truncated; the request is rejected and HTML is `null`. |
| 422 | Unprocessable Content | Some configuration items are invalid or unsupported. Invalid items are discarded, processing continues, and HTML may be available. |
| 500 | Internal Server Error | Unexpected internal error. HTML is `null`; the client does not receive internal details or an exception trace. |

## Empty text

Empty or missing `text` is treated as an empty string. In that case, the Endpoint **does not run Texy** and returns HTTP 200, `success: true`, and `html: ""`.

## Exceeding limits

The Endpoint uses two independent limits:

- `TEXYLA_MAX_REQUEST_SIZE` limits the size of the entire HTTP body in bytes, i.e. the JSON including the text and configuration.
- `TEXYLA_MAX_INPUT_LENGTH` limits the length of the text itself in characters.

If either limit is exceeded, the request is rejected with HTTP 413. Text is never silently truncated and Texy is not run.

## Error codes

Codes are machine-readable message identifiers. The specific list may be extended.

### Request errors (HTTP 400)

| Code | Meaning |
|---|---|
| `INVALID_REQUEST` | A required part of the basic request is missing or has an incorrect type. The variant is given by `params.reason`: `empty_body`, `not_object`, `text_not_string`, `texy_config_not_object`. |
| `INVALID_JSON` | The request body is not valid JSON. |
| `UNSUPPORTED_VERSION` | Unsupported or missing contract version. |

### Texy errors (HTTP 400)

| Code | Meaning |
|---|---|
| `TEXY_INVALID_INPUT` | Texy rejected the input (e.g. invalid UTF-8). |
| `TEXY_ERROR` | General error during Texy processing. |

**Note:** The client receives a **generic message** (`Invalid input text.` / `Text processing failed.`), not the internal exception detail. The detail is logged via `error_log()` (if `TEXYLA_LOG_ERRORS` is `true`).

### Limit errors (HTTP 413)

| Code | Meaning |
|---|---|
| `REQUEST_TOO_LARGE` | The entire HTTP body exceeded the allowed size. |
| `INPUT_TOO_LARGE` | The text exceeded the allowed length. |

### Configuration errors (HTTP 422)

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
| `UNKNOWN_CONFIG_OPTION` | Unknown top-level key. |
| `UNKNOWN_TEXY_CONFIG_OPTION` | Unknown key in `config`. |
| `UNKNOWN_HTML_POLICY_OPTION` | Unknown key in `htmlPolicy`. |
| `UNKNOWN_SYNTAX` | Unknown syntax in `allowedSyntax`. |

### Internal errors (HTTP 500)

| Code | Meaning |
|---|---|
| `INTERNAL_ERROR` | Unexpected internal Endpoint error. |

**Note:** Messages intended for the client must not contain internal details, exception text, server paths, or a stack trace.

## Versioning

- Both the request and the response contain the `version` field.
- The current contract version is `1`.
- The version is incremented on an incompatible change to the contract.
- An unsupported request version is rejected with HTTP 400 and the `UNSUPPORTED_VERSION` code.
