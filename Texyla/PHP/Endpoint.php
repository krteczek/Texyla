<?php

declare(strict_types=1);

namespace Texyla;

use Texy\Texy;
use Texyla\Http\PhpInputStream;
use Texyla\Http\PhpResponseEmitter;
use Texyla\Http\RequestBodyReader;
use Texyla\Http\ResponseEmitter;
use Texy\Syntax;

final class Endpoint
{
    private const CONTRACT_VERSION = 1;

    public function __construct(
        private readonly RequestBodyReader $input = new PhpInputStream(),
        private readonly ResponseEmitter $output = new PhpResponseEmitter(),
    ) {
    }

    public function handle(): void
    {
        $raw = $this->input->read();

        try {
            $request = $this->parseRequest($raw);
            $html = $this->render($request->text, $request->texyConfig);
            $this->emitSuccess($html);
        } catch (EndpointException $e) {
            $this->emitError(400, $e->errorCode, $e->getMessage());
        } catch (\Throwable $e) {
            $this->emitError(500, 'INTERNAL_ERROR', 'Internal error: ' . $e->getMessage());
        }
    }

    private function parseRequest(string $raw): EndpointRequest
    {
        if ($raw === '') {
            throw new EndpointException('INVALID_REQUEST', 'Empty request body.');
        }

        try {
            $data = json_decode($raw, true, flags: JSON_THROW_ON_ERROR);
        } catch (\JsonException $e) {
            throw new EndpointException('INVALID_JSON', 'Invalid JSON: ' . $e->getMessage());
        }

        if (!is_array($data)) {
            throw new EndpointException('INVALID_REQUEST', 'Request must be a JSON object.');
        }

        $version = $data['version'] ?? null;
        if ($version !== self::CONTRACT_VERSION) {
            throw new EndpointException(
                'UNSUPPORTED_VERSION',
                sprintf('Unsupported contract version: %s', var_export($version, true)),
            );
        }

        $text = $data['text'] ?? null;
        if (!is_string($text)) {
            throw new EndpointException('INVALID_REQUEST', 'Field "text" must be a string.');
        }

        $texyConfigRaw = $data['texyConfig'] ?? null;
        if (!is_array($texyConfigRaw)) {
            throw new EndpointException('INVALID_REQUEST', 'Field "texyConfig" must be an object.');
        }

        /** @var array<string, mixed> $texyConfigRaw */
        return new EndpointRequest($text, $texyConfigRaw);
    }

    /**
     * @param array<string, mixed> $texyConfig
     */
    private function render(string $text, array $texyConfig): string
{
    $texy = new Texy();

    // Výchozí stav: vše zakázáno.
    $texy->allowedSyntax = $this->createDefaultDisabledSyntaxes();
    $texy->htmlPolicy->allowedTags = false;
    $texy->htmlPolicy->allowedClasses = false;
    $texy->htmlPolicy->allowedStyles = false;

    $this->applyConfig($texy, $texyConfig);

    return $texy->toHtml($text);
}

/**
 * @return array<string, false>
 */
private function createDefaultDisabledSyntaxes(): array
{
    $reflection = new \ReflectionClass(Syntax::class);
    $result = [];

    foreach ($reflection->getConstants() as $name => $value) {
        if (!is_string($value)) {
            continue;
        }

        $constant = $reflection->getReflectionConstant($name);
        if ($constant === false) {
            continue;
        }

        if ($constant->getAttributes(\Deprecated::class) !== []) {
            continue;
        }

        $result[$value] = false;
    }

    return $result;
}

    /**
     * @param array<string, mixed> $texyConfig
     */
    private function applyConfig(Texy $texy, array $texyConfig): void
    {
        // allowedSyntax
        $allowedSyntax = $texyConfig['allowedSyntax'] ?? [];
        if (!is_array($allowedSyntax)) {
            throw new EndpointException('INVALID_CONFIG', 'texyConfig.allowedSyntax must be an object.');
        }

        foreach ($allowedSyntax as $name => $enabled) {
            if (!is_string($name)) {
                throw new EndpointException('INVALID_CONFIG', 'texyConfig.allowedSyntax keys must be strings.');
            }
            if (!is_bool($enabled)) {
                throw new EndpointException('INVALID_CONFIG', 'texyConfig.allowedSyntax values must be booleans.');
            }
            $texy->allowedSyntax[$name] = $enabled;
        }

        // htmlPolicy
        $htmlPolicy = $texyConfig['htmlPolicy'] ?? [];
        if (!is_array($htmlPolicy)) {
            throw new EndpointException('INVALID_CONFIG', 'texyConfig.htmlPolicy must be an object.');
        }
        /** @var array<string, mixed> $htmlPolicy */

        if (array_key_exists('allowedTags', $htmlPolicy)) {
            $value = $htmlPolicy['allowedTags'];
            if (is_bool($value)) {
                $texy->htmlPolicy->allowedTags = $value;
            } elseif (is_array($value)) {
                $texy->htmlPolicy->allowedTags = $this->validateAllowedTags($value);
            } else {
                throw new EndpointException('INVALID_CONFIG', 'texyConfig.htmlPolicy.allowedTags must be a boolean or object.');
            }
        }

        if (array_key_exists('allowedClasses', $htmlPolicy)) {
            $value = $htmlPolicy['allowedClasses'];
            if (is_bool($value)) {
                $texy->htmlPolicy->allowedClasses = $value;
            } elseif (is_array($value)) {
                $texy->htmlPolicy->allowedClasses = $this->validateStringList($value, 'texyConfig.htmlPolicy.allowedClasses');
            } else {
                throw new EndpointException('INVALID_CONFIG', 'texyConfig.htmlPolicy.allowedClasses must be a boolean or array.');
            }
        }

        if (array_key_exists('allowedStyles', $htmlPolicy)) {
            $value = $htmlPolicy['allowedStyles'];
            if (is_bool($value)) {
                $texy->htmlPolicy->allowedStyles = $value;
            } elseif (is_array($value)) {
                $texy->htmlPolicy->allowedStyles = $this->validateStringList($value, 'texyConfig.htmlPolicy.allowedStyles');
            } else {
                throw new EndpointException('INVALID_CONFIG', 'texyConfig.htmlPolicy.allowedStyles must be a boolean or array.');
            }
        }

        // config
        $config = $texyConfig['config'] ?? [];
        if (!is_array($config)) {
            throw new EndpointException('INVALID_CONFIG', 'texyConfig.config must be an object.');
        }
        /** @var array<string, mixed> $config */
        $this->applyTexyConfig($texy, $config);
    }

    /**
     * @param array<mixed, mixed> $value
     * @return array<array<int, string>|bool|string>
     */
    private function validateAllowedTags(array $value): array
    {
        $result = [];
        foreach ($value as $tag => $attrs) {
            if (!is_string($tag)) {
                throw new EndpointException('INVALID_CONFIG', 'texyConfig.htmlPolicy.allowedTags keys must be strings.');
            }
            if (is_bool($attrs) || is_string($attrs)) {
                $result[$tag] = $attrs;
            } elseif (is_array($attrs)) {
                $list = [];
                foreach ($attrs as $attr) {
                    if (!is_string($attr)) {
                        throw new EndpointException('INVALID_CONFIG', sprintf('texyConfig.htmlPolicy.allowedTags[%s] must contain only strings.', $tag));
                    }
                    $list[] = $attr;
                }
                $result[$tag] = $list;
            } else {
                throw new EndpointException('INVALID_CONFIG', sprintf('texyConfig.htmlPolicy.allowedTags[%s] must be a boolean, string, or array.', $tag));
            }
        }
        return $result;
    }

    /**
     * @param array<mixed, mixed> $value
     * @return list<string>
     */
    private function validateStringList(array $value, string $path): array
    {
        $result = [];
        foreach ($value as $item) {
            if (!is_string($item)) {
                throw new EndpointException('INVALID_CONFIG', sprintf('%s must contain only strings.', $path));
            }
            $result[] = $item;
        }
        return $result;
    }

    /**
     * @param array<string, mixed> $config
     */
    private function applyTexyConfig(Texy $texy, array $config): void
    {
        $boolProps = ['typography', 'hyphenation', 'headingIds', 'mergeLines'];
        foreach ($boolProps as $prop) {
            if (!array_key_exists($prop, $config)) {
                continue;
            }
            if (!is_bool($config[$prop])) {
                throw new EndpointException('INVALID_CONFIG', sprintf('texyConfig.config.%s must be a boolean.', $prop));
            }
            $texy->config->$prop = $config[$prop];
        }

        if (array_key_exists('locale', $config)) {
            if (!is_string($config['locale'])) {
                throw new EndpointException('INVALID_CONFIG', 'texyConfig.config.locale must be a string.');
            }
            $texy->config->locale = $config['locale'];
        }

        if (array_key_exists('headingTop', $config)) {
            if (!is_int($config['headingTop'])) {
                throw new EndpointException('INVALID_CONFIG', 'texyConfig.config.headingTop must be an integer.');
            }
            $texy->config->headingTop = $config['headingTop'];
        }

        if (array_key_exists('headingIdPrefix', $config)) {
            if (!is_string($config['headingIdPrefix'])) {
                throw new EndpointException('INVALID_CONFIG', 'texyConfig.config.headingIdPrefix must be a string.');
            }
            $texy->config->headingIdPrefix = $config['headingIdPrefix'];
        }

        if (array_key_exists('hyphenationWordLimit', $config)) {
            if (!is_int($config['hyphenationWordLimit'])) {
                throw new EndpointException('INVALID_CONFIG', 'texyConfig.config.hyphenationWordLimit must be an integer.');
            }
            $texy->config->hyphenationWordLimit = $config['hyphenationWordLimit'];
        }
    }

    private function emitSuccess(string $html): void
    {
        $this->emit(200, [
            'version' => self::CONTRACT_VERSION,
            'success' => true,
            'html' => $html,
            'errors' => [],
            'warnings' => [],
        ]);
    }

    private function emitError(int $status, string $code, string $message): void
    {
        $this->emit($status, [
            'version' => self::CONTRACT_VERSION,
            'success' => false,
            'html' => null,
            'errors' => [
                ['code' => $code, 'message' => $message],
            ],
            'warnings' => [],
        ]);
    }

    /**
     * @param array<string, mixed> $data
     */
    private function emit(int $status, array $data): void
    {
        $json = json_encode($data, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
        $this->output->emit($status, ['Content-Type' => 'application/json; charset=utf-8'], $json);
    }
}