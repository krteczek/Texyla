import { defineConfig } from 'vitest/config';

export default defineConfig({
    test: {
        environment: 'jsdom',
        include: ['tests/Js/**/*.test.{js,ts}'],
        // Testy si v každém beforeEach vytvářejí nový JSDOM a znovu importují
        // celou knihovnu (vi.resetModules). Na pomalých strojích (Windows,
        // antivirus, studená cache) první test snadno přesáhne výchozích 5 s.
        // Vypršený test pak nechá doběhnout import knihovny do cizího testu
        // a ten spadne na „window.Texyla již existuje“.
        testTimeout: 30_000,
        hookTimeout: 30_000,
    },
});