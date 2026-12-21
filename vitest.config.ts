import { defineConfig } from 'vitest/config';

export default defineConfig({
    test: {
        environment: 'jsdom',
        include: ['tests/Js/**/*.test.{js,ts}'],
        // The tests create a new JSDOM in every beforeEach and re-import the
        // whole library (vi.resetModules). On slow machines (Windows,
        // antivirus, cold cache) the first test easily exceeds the default
        // 5 s. The timed-out test then lets the library import finish inside
        // another test, which fails with "window.Texyla already exists".
        testTimeout: 30_000,
        hookTimeout: 30_000,
    },
});