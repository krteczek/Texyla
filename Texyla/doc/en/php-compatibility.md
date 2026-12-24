# PHP compatibility

Texyla requires **PHP 8.4 or newer** (`"php": ">=8.4"` in `composer.json`)
and Texy! 4 (`texy/texy ^4.0`). Texyla needs no PHP extension beyond what
Texy itself requires.

## Verified versions

| PHP version | Status |
|---|---|
| 8.4 | The baseline supported version; CI runs on it (Ubuntu and Windows). |
| 8.5 | Compatible, verified by running: the full test suite passed with no deprecations or warnings, static analysis with no findings. |
| 8.6 | Compatible according to limited verification by running (lint of all files, static analysis, rendering through the endpoint with output identical to 8.5) and a code review against PHP 8.6 deprecations and behavior changes. The full test suite has not run on 8.6 yet. |

A code review against PHP 8.5 and 8.6 deprecations found no occurrence in
Texyla, and no dependency blocks the newer versions.

## What has not been verified

- **Windows on PHP 8.5 and 8.6** – verification ran on Linux; Windows in CI
  currently runs only on PHP 8.4.
- **The intl extension on PHP 8.5 and 8.6** – local verification ran
  without it; CI installs intl for PHP 8.4.
- **The full test suite on PHP 8.6** – see the table above.

Once CI runs on PHP 8.5 and 8.6 as well, this page will be updated
according to its results.
