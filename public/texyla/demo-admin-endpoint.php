<?php

declare(strict_types=1);

// Demo-only preview endpoint for the admin profile.
//
// The admin demo profile is broader than the shipped server ceiling
// (CSS classes and inline styles), so its preview cannot go through
// the published texyla-endpoint.php, which applies the shipped
// ceiling. This endpoint points Texyla at the demo ceiling in
// demo/config/texyla-security.json instead; that file differs from
// the shipped one only in allowedClasses/allowedStyles. Forum and
// lite keep using the published endpoint with the shipped ceiling.
//
// This file is part of the demo, not of the library: it is excluded
// from the Composer package. In a real application an endpoint this
// broad belongs behind the same authentication as the admin editor
// itself; do not copy it onto a public website as is.

define('TEXYLA_CONFIG_DIR', __DIR__ . '/../../demo/config');

// Same request body limit as the published endpoint (160 KiB).
if (!defined('TEXYLA_MAX_REQUEST_SIZE')) {
    define('TEXYLA_MAX_REQUEST_SIZE', 163840);
}
if (!defined('TEXYLA_LOG_ERRORS')) {
    define('TEXYLA_LOG_ERRORS', false);
}

require __DIR__ . '/../../vendor/autoload.php';

(new Texyla\Endpoint())->handle();
