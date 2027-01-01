<?php

declare(strict_types=1);

// Worst-case memory probe for EndpointTest: dense list markup filling
// the default 80 KiB request-body cap, rendered by Texy under a real
// memory_limit=128M (set by the test via -d). Texy processing costs
// roughly 1 MB of peak memory per 1 KB of dense input, so the body
// cap and the memory limit have to stay in proportion.

require __DIR__ . '/../../../vendor/autoload.php';

$text = str_repeat("- a\n", 20480); // 81920 B = default body cap
$texy = new Texy\Texy();
$html = $texy->toHtml($text);

echo 'OK ', strlen($html), ' ', round(memory_get_peak_usage(true) / 1048576, 1), " MiB\n";
