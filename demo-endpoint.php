<?php

declare(strict_types=1);

define('TEXYLA_ENTRY', true);

require __DIR__ . '/vendor/autoload.php';

(new Texyla\Endpoint())->handle();