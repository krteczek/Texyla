<?php

declare(strict_types=1);

// Worst-case memory probe for EndpointTest: a real Endpoint request
// whose body fills the generated endpoint's default cap with dense
// table markup (the heaviest measured case), rendered under a real
// memory_limit=128M (set by the test via -d). Texy processing costs
// roughly 1 MB of peak memory per 1 KB of dense input, so the body
// cap and the memory limit have to stay in proportion.
//
// The cap is read from the endpoint stub — the same value publish
// writes into texyla-endpoint.php — so raising the stub default
// without raising memory_limit makes this probe fail instead of
// silently probing a stale size.

$stub = file_get_contents(__DIR__ . '/../../../Texyla/stubs/texyla-endpoint.php.stub');

if ($stub === false || preg_match("/define\('TEXYLA_MAX_REQUEST_SIZE', (\d+)\)/", $stub, $matches) !== 1) {
    fwrite(STDERR, "Cannot read TEXYLA_MAX_REQUEST_SIZE from the endpoint stub.\n");
    exit(2);
}

$maxRequestSize = (int) $matches[1];
define('TEXYLA_MAX_REQUEST_SIZE', $maxRequestSize);
define('TEXYLA_LOG_ERRORS', false);

require __DIR__ . '/../../../vendor/autoload.php';

// Fill the body cap with dense table rows. The JSON overhead is the
// encoded request with an empty text; each row costs its JSON-encoded
// length (the newline escapes to two bytes). The configuration only
// enables the table syntax (an empty configuration would parse no
// markup at all), leaving the most room for text, i.e. the worst
// case for memory.
$row = "|a|b|\n";
$config = (object) ['allowedSyntax' => ['table']];
$overhead = strlen(json_encode(
    ['version' => 2, 'text' => '', 'texyConfig' => $config],
    JSON_THROW_ON_ERROR,
));
$rows = intdiv($maxRequestSize - $overhead, strlen(json_encode($row, JSON_THROW_ON_ERROR)) - 2);
$body = json_encode(
    ['version' => 2, 'text' => str_repeat($row, $rows), 'texyConfig' => $config],
    JSON_THROW_ON_ERROR,
);

$output = new Texyla\Tests\Http\CapturingResponseEmitter();
$endpoint = new Texyla\Endpoint(
    new Texyla\Tests\Http\StringRequestBodyReader($body),
    $output,
    new Texyla\Tests\Http\FixedRequestContext(),
);
$endpoint->handle();

if ($output->statusCode !== 200) {
    fwrite(STDERR, 'Endpoint answered HTTP ' . ($output->statusCode ?? 'none') . ".\n");
    exit(1);
}

echo 'OK ', strlen($body), ' ', round(memory_get_peak_usage(true) / 1048576, 1), " MiB\n";
