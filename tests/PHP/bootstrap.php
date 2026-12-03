
<?php

declare(strict_types=1);

define('TEXYLA_ENTRY', true);

// Test security configuration.
define('TEXYLA_MAX_INPUT_LENGTH', 65536);
define('TEXYLA_MAX_REQUEST_SIZE', 1048576);
define('TEXYLA_LOG_ERRORS', false);

require __DIR__ . '/../../vendor/autoload.php';
