<?php

declare(strict_types=1);

// Texyla endpoint security configuration.
// Adjust these values for the requirements of your installation.

define('TEXYLA_MAX_INPUT_LENGTH', 65536);
define('TEXYLA_MAX_REQUEST_SIZE', 1048576);
define('TEXYLA_LOG_ERRORS', false);

define('TEXYLA_ENTRY', true);

require __DIR__ . '/../vendor/autoload.php';

// Serverový strop – co je na tomto serveru přípustné – se hledá takto:
//
//   1. {TEXYLA_CONFIG_DIR}/texyla-security.json   adresář aplikace (konstanta níže)
//   2. Texyla/config/texyla-security.json         soubor dodávaný s knihovnou
//
// Když soubor v adresáři aplikace neexistuje, použije se dodávaný.
// Když existuje a je rozbitý, endpoint vrátí HTTP 500 – politika se
// nikdy nesmí tiše změnit na jinou.
//
// define('TEXYLA_CONFIG_DIR', __DIR__ . '/../config');
//
// Pro tento konkrétní endpoint lze strop přebít nebo vypnout:
//
//   (new Texyla\Endpoint(serverConfig: []))->handle();          // bez stropu
//   (new Texyla\Endpoint(serverConfig: $jinyStrop))->handle();  // vlastní strop

(new Texyla\Endpoint())->handle();
