<?php

declare(strict_types=1);

namespace Texyla;

/**
 * Sestavování chyb a varování pro odpověď endpointu.
 *
 * Interní třída.
 *
 * @internal
 */
final class ConfigMessages
{
    /**
     * @param array{
     *     error: list<array{code: string, message: string}>,
     *     warning: list<array{code: string, message: string}>
     * } $messages
     */
    public static function addError(
        array &$messages,
        string $code,
        string $message,
    ): void {
        $messages['error'][] = [
            'code' => $code,
            'message' => $message,
        ];
    }

    /**
     * @param array{
     *     error: list<array{code: string, message: string}>,
     *     warning: list<array{code: string, message: string}>
     * } $messages
     */
    public static function addWarning(
        array &$messages,
        string $code,
        string $message,
    ): void {
        $messages['warning'][] = [
            'code' => $code,
            'message' => $message,
        ];
    }
}
