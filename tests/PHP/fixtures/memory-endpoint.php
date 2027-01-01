<?php

declare(strict_types=1);

// Worst-case memory probe for EndpointTest: a real Endpoint request
// whose body fills the generated endpoint's default cap, rendered
// under a real memory_limit=128M (set by the test via -d). Texy
// processing costs roughly 1 MB of peak memory per 1 KB of dense
// input, so the body cap and the memory limit have to stay in
// proportion.
//
// The cap is read from the endpoint stub — the same value publish
// writes into texyla-endpoint.php — so raising the stub default
// without raising memory_limit makes this probe fail instead of
// silently probing a stale size.
//
// Modes (argv[1]):
// - tables (default): dense table markup, the heaviest measured
//   case for the parser alone.
// - combined: dense table rows whose cells carry a link, an image,
//   a quote pair and an emoticon, with every repeated configuration
//   string at its length limit (base URLs 512 B, classes 128 B,
//   quotes 64 B, heading prefix 128 B). The output ceiling is only
//   checked after rendering, so this probes the peak spent building
//   the amplified HTML, not just parsing the input.

$stub = file_get_contents(__DIR__ . '/../../../Texyla/stubs/texyla-endpoint.php.stub');

if ($stub === false || preg_match("/define\('TEXYLA_MAX_REQUEST_SIZE', (\d+)\)/", $stub, $matches) !== 1) {
    fwrite(STDERR, "Cannot read TEXYLA_MAX_REQUEST_SIZE from the endpoint stub.\n");
    exit(2);
}

$maxRequestSize = (int) $matches[1];
define('TEXYLA_MAX_REQUEST_SIZE', $maxRequestSize);
define('TEXYLA_LOG_ERRORS', false);

require __DIR__ . '/../../../vendor/autoload.php';

$mode = $argv[1] ?? 'tables';

if ($mode === 'combined') {
    $quote = str_repeat('q', 64);
    $class = str_repeat('c', 128);
    $config = (object) [
        'allowedSyntax' => [
            'table',
            'phrase/link',
            'link/url',
            'image',
            'phrase/quote',
            'emoticon',
            'heading/underlined',
        ],
        'config' => (object) [
            'typography' => true,
            'locale' => 'cs',
            'locales' => (object) [
                'cs' => (object) [
                    'quotes' => [$quote, $quote, $quote, $quote],
                    'oneLetterWords' => str_repeat('w', 256),
                ],
            ],
            'headingIds' => true,
            'headingIdPrefix' => str_repeat('h', 128),
        ],
        'urlPolicy' => (object) ['linkSchemes' => [], 'imageSchemes' => []],
        'htmlOutput' => (object) [
            'linkBaseUrl' => '/' . str_repeat('a', 511),
            'imageBaseUrl' => '/' . str_repeat('b', 511),
            'emoticonClass' => $class,
            'figureClass' => $class,
            'textAlignClasses' => (object) [
                'left' => $class,
                'right' => $class,
                'center' => $class,
                'justify' => $class,
            ],
            'verticalAlignClasses' => (object) [
                'top' => $class,
                'middle' => $class,
                'bottom' => $class,
            ],
            'floatClasses' => (object) ['left' => $class, 'right' => $class],
            'horizontalRuleClasses' => (object) ['-' => $class, '*' => $class],
        ],
    ];
    // One row repeats the link base URL, the image base URL, a quote
    // pair (two 64 B quotes) and the emoticon class into the output.
    $row = "|a:[x]|[*x*]|\"a\"|:-)|\n";
} elseif ($mode === 'tables') {
    // The configuration only enables the table syntax (an empty
    // configuration would parse no markup at all), leaving the most
    // room for text, i.e. the worst case for parser memory.
    $config = (object) ['allowedSyntax' => ['table']];
    $row = "|a|b|\n";
} else {
    fwrite(STDERR, "Unknown mode {$mode}.\n");
    exit(2);
}

// Fill the body cap. The JSON overhead is the encoded request with
// an empty text; each row costs its JSON-encoded length (escapes
// included).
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

echo 'OK ', $mode, ' ', strlen($body), ' ', round(memory_get_peak_usage(true) / 1048576, 1), " MiB\n";
