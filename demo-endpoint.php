<?php

declare(strict_types=1);

// Texyla endpoint security configuration.
// Adjust these values for the requirements of your installation.

define('TEXYLA_MAX_INPUT_LENGTH', 65536);
define('TEXYLA_MAX_REQUEST_SIZE', 1048576);
define('TEXYLA_LOG_ERRORS', false);

define('TEXYLA_ENTRY', true);

require __DIR__ . '/vendor/autoload.php';

(new Texyla\Endpoint())->handle();