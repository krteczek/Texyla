<?php

declare(strict_types=1);

namespace Texyla\Config;

/**
 * Serializovatelná konfigurace Texy 4.
 * Nepodporuje callbacky, vlastní renderery ani AST průchody.
 */
final class TexyConfig
{
    /**
     * @param array<string, bool>        $allowedSyntax
     * @param array<string, mixed>|false $allowedTags
     * @param list<string>|false         $allowedClasses
     * @param list<string>|false         $allowedStyles
     * @param array<string, mixed>       $config
     */
    public function __construct(
        public readonly array $allowedSyntax = [],
        public readonly array|false $allowedTags = false,
        public readonly array|false $allowedClasses = false,
        public readonly array|false $allowedStyles = false,
        public readonly array $config = [],
    ) {
    }

    /**
     * @return array{
     *     allowedSyntax: array<string, bool>,
     *     htmlPolicy: array{
     *         allowedTags: array<string, mixed>|false,
     *         allowedClasses: list<string>|false,
     *         allowedStyles: list<string>|false,
     *     },
     *     config: array<string, mixed>,
     * }
     */
    public function toArray(): array
    {
        return [
            'allowedSyntax' => $this->allowedSyntax,
            'htmlPolicy' => [
                'allowedTags' => $this->allowedTags,
                'allowedClasses' => $this->allowedClasses,
                'allowedStyles' => $this->allowedStyles,
            ],
            'config' => $this->config,
        ];
    }
}