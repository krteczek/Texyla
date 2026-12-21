<?php

declare(strict_types=1);

namespace Texyla\Tests;

use PHPUnit\Framework\TestCase;
use Texy\HeadingBalancing;
use Texy\Texy;
use Texyla\Config;
use Texyla\Endpoint;

/**
 * Kompletní přenos konfigurace Texy! 4: extrakce, aplikace, validace
 * a shoda výstupu původní instance s endpointem.
 */
final class ConfigTransferTest extends TestCase
{
    /**
     * Instance s výrazně nestandardní, ale přenositelnou konfigurací.
     */
    private function configuredTexy(): Texy
    {
        $texy = new Texy();

        foreach (Config::loadValidSyntaxKeys() as $key) {
            $texy->allowedSyntax[$key] = true;
        }

        $texy->config->typography = true;
        $texy->config->locales['xx'] = [
            'quotes' => ['«', '»', '‹', '›'],
            'oneLetterWords' => 'a',
        ];
        $texy->config->locale = 'xx';
        $texy->config->hyphenation = true;
        $texy->config->hyphenationWordLimit = 5;
        $texy->config->headingTop = 2;
        $texy->config->headingIds = true;
        $texy->config->headingIdPrefix = 'nadpis-';
        $texy->config->headingBalancing = HeadingBalancing::Fixed;
        $texy->config->headingMoreMeansHigher = false;
        $texy->config->mergeLines = false;
        // emoticons se nepřenáší: mapa žije v texyla-emoticons.json.
        $texy->config->emoticons = [':-)' => '🙂', '(vlastni)' => '★'];

        $texy->htmlPolicy->allowedTags = ['div' => ['class'], 'span' => true];
        $texy->htmlPolicy->allowedClasses = ['x'];
        $texy->htmlPolicy->allowedStyles = ['color'];

        $texy->urlPolicy->linkPattern = '~https?:|mailto:|tel:~A';
        $texy->urlPolicy->imagePattern = '~https?:~A';

        $texy->htmlOutput->indent = true;
        $texy->htmlOutput->preserveSpaces = ['pre', 'code'];
        $texy->htmlOutput->baseIndent = 2;
        $texy->htmlOutput->lineWrap = 40;
        $texy->htmlOutput->textAlignClasses = [
            'left' => 'vlevo',
            'right' => null,
            'center' => 'stred',
            'justify' => null,
        ];
        $texy->htmlOutput->verticalAlignClasses = [
            'top' => 'nahore',
            'middle' => null,
            'bottom' => null,
        ];
        $texy->htmlOutput->floatClasses = ['left' => 'plave-vlevo', 'right' => null];
        $texy->htmlOutput->obfuscateEmail = false;
        $texy->htmlOutput->imageParagraphTag = 'section';
        $texy->htmlOutput->shortenUrls = false;
        $texy->htmlOutput->emoticonClass = 'smajlik';
        $texy->htmlOutput->figureTag = 'aside';
        $texy->htmlOutput->figureClass = 'obrazek';
        $texy->htmlOutput->horizontalRuleClasses = ['-' => 'cara', '*' => null];
        $texy->htmlOutput->passHtmlComments = false;
        $texy->htmlOutput->imageBaseUrl = '/img/';
        $texy->htmlOutput->imageBasePath = '/tajna/cesta/na/disku';
        $texy->htmlOutput->linkNoFollow = true;
        $texy->htmlOutput->linkBaseUrl = '/zaklad/';
        $texy->htmlOutput->phraseTags = [
            'strong' => 'b',
            'emphasis' => 'i',
            'inserted' => 'ins',
            'deleted' => 'del',
            'superscript' => 'sup',
            'subscript' => 'sub',
            'span' => 'span',
            'abbreviation' => 'abbr',
            'quote' => 'q',
            'code' => 'kbd',
        ];

        return $texy;
    }

    /**
     * Konfigurace tak, jak ji vidí endpoint: přes JSON round-trip.
     *
     * @return array<string, mixed>
     */
    private function transferredConfig(Texy $texy): array
    {
        $config = Config::extract($texy);
        unset($config['warnings']);

        $decoded = json_decode(
            Config::toJson($config),
            true,
            flags: JSON_THROW_ON_ERROR,
        );
        self::assertIsArray($decoded);

        /** @var array<string, mixed> $decoded */
        return $decoded;
    }

    public function testExtractContainsAllTransferableBlocks(): void
    {
        $config = Config::extract($this->configuredTexy());

        self::assertSame(
            ['allowedSyntax', 'warnings', 'config', 'htmlPolicy', 'urlPolicy', 'htmlOutput'],
            array_keys($config),
        );
        self::assertSame(
            [
                'typography', 'locale', 'locales', 'hyphenation',
                'hyphenationWordLimit', 'headingTop', 'headingIds',
                'headingIdPrefix', 'headingBalancing',
                'headingMoreMeansHigher', 'mergeLines',
            ],
            array_keys($config['config']),
        );
        self::assertSame('fixed', $config['config']['headingBalancing']);
        self::assertSame(
            ['linkPattern' => '~https?:|mailto:|tel:~A', 'imagePattern' => '~https?:~A'],
            $config['urlPolicy'],
        );
        self::assertArrayNotHasKey('imageBasePath', $config['htmlOutput']);
        self::assertStringNotContainsString(
            '/tajna/cesta',
            Config::toJson($config),
        );
    }

    public function testApplyRestoresEveryProperty(): void
    {
        $original = $this->configuredTexy();
        $restored = new Texy();

        $messages = Config::apply($restored, $this->transferredConfig($original));

        self::assertSame([], $messages['error']);
        self::assertSame([], $messages['warning']);

        $enabled = static function (Texy $texy): array {
            $keys = array_keys(array_filter($texy->allowedSyntax));
            sort($keys);

            return $keys;
        };
        self::assertSame($enabled($original), $enabled($restored));
        self::assertSame($original->config->typography, $restored->config->typography);
        self::assertSame($original->config->locale, $restored->config->locale);
        self::assertSame($original->config->locales, $restored->config->locales);
        self::assertSame($original->config->hyphenation, $restored->config->hyphenation);
        self::assertSame($original->config->hyphenationWordLimit, $restored->config->hyphenationWordLimit);
        self::assertSame($original->config->headingTop, $restored->config->headingTop);
        self::assertSame($original->config->headingIds, $restored->config->headingIds);
        self::assertSame($original->config->headingIdPrefix, $restored->config->headingIdPrefix);
        self::assertSame($original->config->headingBalancing, $restored->config->headingBalancing);
        self::assertSame($original->config->headingMoreMeansHigher, $restored->config->headingMoreMeansHigher);
        self::assertSame($original->config->mergeLines, $restored->config->mergeLines);
        // Mapa emotikonů se nepřenáší, obnovená instance má výchozí.
        self::assertSame((new Texy())->config->emoticons, $restored->config->emoticons);

        self::assertSame($original->htmlPolicy->allowedTags, $restored->htmlPolicy->allowedTags);
        self::assertSame($original->htmlPolicy->allowedClasses, $restored->htmlPolicy->allowedClasses);
        self::assertSame($original->htmlPolicy->allowedStyles, $restored->htmlPolicy->allowedStyles);

        self::assertSame($original->urlPolicy->linkPattern, $restored->urlPolicy->linkPattern);
        self::assertSame($original->urlPolicy->imagePattern, $restored->urlPolicy->imagePattern);
        // Sdílená instance: htmlPolicy musí vidět tutéž politiku.
        self::assertSame($restored->urlPolicy, $restored->htmlPolicy->urlPolicy);

        foreach ([
            'indent', 'preserveSpaces', 'baseIndent', 'lineWrap',
            'textAlignClasses', 'verticalAlignClasses', 'floatClasses',
            'obfuscateEmail', 'imageParagraphTag', 'shortenUrls',
            'emoticonClass', 'figureTag', 'figureClass',
            'horizontalRuleClasses', 'passHtmlComments', 'imageBaseUrl',
            'linkNoFollow', 'linkBaseUrl', 'phraseTags',
        ] as $property) {
            self::assertSame(
                $original->htmlOutput->$property,
                $restored->htmlOutput->$property,
                'htmlOutput.' . $property,
            );
        }

        // Server-only cesta se nepřenáší.
        self::assertNull($restored->htmlOutput->imageBasePath);
    }

    public function testNullFalseAndEmptyValuesSurvive(): void
    {
        $texy = new Texy();
        $texy->config->typography = false;
        $texy->config->headingIdPrefix = '';
        $texy->urlPolicy->linkPattern = null;
        $texy->urlPolicy->imagePattern = null;
        $texy->htmlOutput->indent = false;
        $texy->htmlOutput->preserveSpaces = [];
        $texy->htmlOutput->emoticonClass = '';
        $texy->htmlOutput->figureClass = null;
        $texy->htmlOutput->imageBaseUrl = '';
        $texy->htmlOutput->linkBaseUrl = null;
        $texy->htmlOutput->phraseTags = [];
        $texy->htmlOutput->horizontalRuleClasses = [];
        $texy->htmlPolicy->allowedTags = [];
        $texy->htmlPolicy->allowedClasses = false;

        $restored = new Texy();
        $messages = Config::apply($restored, $this->transferredConfig($texy));

        self::assertSame([], $messages['error']);
        self::assertFalse($restored->config->typography);
        self::assertSame('', $restored->config->headingIdPrefix);
        self::assertNull($restored->urlPolicy->linkPattern);
        self::assertNull($restored->urlPolicy->imagePattern);
        self::assertFalse($restored->htmlOutput->indent);
        self::assertSame([], $restored->htmlOutput->preserveSpaces);
        self::assertSame('', $restored->htmlOutput->emoticonClass);
        self::assertNull($restored->htmlOutput->figureClass);
        self::assertSame('', $restored->htmlOutput->imageBaseUrl);
        self::assertNull($restored->htmlOutput->linkBaseUrl);
        self::assertSame([], $restored->htmlOutput->phraseTags);
        self::assertSame([], $restored->htmlOutput->horizontalRuleClasses);
        self::assertSame([], $restored->htmlPolicy->allowedTags);
        self::assertFalse($restored->htmlPolicy->allowedClasses);
    }

    /**
     * Výchozí new Texy() má allowedTags se všemi známými značkami
     * a globálním '*'; extract ho musí normalizovat tak, aby vlastní
     * validace (JS i apply()) konfiguraci přijala.
     */
    public function testDefaultTexyRoundTrip(): void
    {
        $original = new Texy();
        $config = Config::extract($original);
        unset($config['warnings']);

        $allowedTags = $config['htmlPolicy']['allowedTags'];
        self::assertIsArray($allowedTags);
        self::assertArrayNotHasKey('*', $allowedTags);
        self::assertSame(true, $allowedTags['strong'] ?? null);

        // Tvar jako na endpointu: JSON objekty zůstávají stdClass.
        $decoded = json_decode(
            Config::toJson($config),
            false,
            flags: JSON_THROW_ON_ERROR,
        );
        self::assertInstanceOf(\stdClass::class, $decoded);

        /** @var array<string, mixed> $transferred */
        $transferred = get_object_vars($decoded);

        $restored = new Texy();
        $messages = Config::apply($restored, $transferred);

        self::assertSame([], $messages['error']);
        self::assertSame([], $messages['warning']);

        $expectedTags = $original->htmlPolicy->allowedTags;
        self::assertIsArray($expectedTags);
        unset($expectedTags['*']);
        self::assertSame($expectedTags, $restored->htmlPolicy->allowedTags);

        $text = '<strong title="x">raw</strong> a **tučné**';
        self::assertSame($original->toHtml($text), $restored->toHtml($text));
    }

    /**
     * Seznamový tvar allowedTags ('strong' = značka bez atributů)
     * se extrahuje jako mapa, ne jako JSON objekt s číselnými klíči.
     */
    public function testListShapeAllowedTagsRoundTrip(): void
    {
        $texy = new Texy();
        $texy->htmlPolicy->allowedTags = ['strong', 'em', 'a' => ['href']];

        $config = Config::extract($texy);
        self::assertSame(
            ['strong' => [], 'em' => [], 'a' => ['href']],
            $config['htmlPolicy']['allowedTags'],
        );

        $restored = new Texy();
        $messages = Config::apply($restored, $this->transferredConfig($texy));

        self::assertSame([], $messages['error']);
        self::assertSame(
            ['strong' => [], 'em' => [], 'a' => ['href']],
            $restored->htmlPolicy->allowedTags,
        );
    }

    /**
     * Globální '*' atributy platí v Texy na každém prvku; kontrakt
     * klíč '*' nezná, takže se rozpustí do jednotlivých značek.
     */
    public function testGlobalStarAttributesDissolveIntoTags(): void
    {
        $texy = new Texy();
        $texy->htmlPolicy->allowedTags = [
            'strong' => [],
            'a' => ['href'],
            'span' => true,
            '*' => ['title', 'lang'],
        ];

        $config = Config::extract($texy);
        self::assertSame(
            [
                'strong' => ['title', 'lang'],
                'a' => ['href', 'title', 'lang'],
                'span' => true,
            ],
            $config['htmlPolicy']['allowedTags'],
        );

        $texy->htmlPolicy->allowedTags = ['strong' => [], '*' => true];

        $config = Config::extract($texy);
        self::assertSame(
            ['strong' => true],
            $config['htmlPolicy']['allowedTags'],
        );

        $restored = new Texy();
        $messages = Config::apply($restored, $this->transferredConfig($texy));
        self::assertSame([], $messages['error']);
    }

    public function testBothHeadingBalancingValues(): void
    {
        foreach (HeadingBalancing::cases() as $case) {
            $texy = new Texy();
            $texy->config->headingBalancing = $case;

            $restored = new Texy();
            Config::apply($restored, $this->transferredConfig($texy));

            self::assertSame($case, $restored->config->headingBalancing);
        }
    }

    /**
     * Shoda výstupu původní instance a endpointu na korpusu textů,
     * který cvičí jednotlivé přenášené vlastnosti.
     */
    public function testEndpointOutputMatchesOriginalInstance(): void
    {
        $original = $this->configuredTexy();
        // Generování id nadpisů potřebuje ext-intl (Texy Helpers::toAscii).
        // CI ji instaluje vždy; tam její absence nesmí test tiše oslabit.
        if (getenv('CI') !== false) {
            self::assertTrue(
                extension_loaded('intl'),
                'CI musí mít ext-intl, aby se cvičilo generování id nadpisů.',
            );
        }
        $original->config->headingIds = extension_loaded('intl');
        $config = $this->transferredConfig($original);
        // Mapa emotikonů se nepřenáší; endpoint ji dostane ze serveru
        // (tady injekcí téže mapy, jakou má originál).
        $endpoint = new Endpoint(
            serverConfig: [],
            emoticons: $original->config->emoticons,
        );

        $corpus = [
            // Nadpisy: headingTop, headingIds, prefix, balancing, moreMeansHigher.
            "#### Hlavní nadpis ####\n\n### Podnadpis ###\n\nText.",
            "Nadpis\n======\n\nPodnadpis\n---------",
            // Typografie a vlastní locale (uvozovky «»), jednopísmenná slova.
            '"uvozovky" a slovo a další -- pomlčka',
            // Dělení slov a mergeLines=false.
            "dlouheslovo a další text\nnový řádek téhož odstavce",
            // Emotikony ze serverové mapy.
            'Ahoj :-) a (vlastni)',
            // Odkazy: urlPolicy, linkBaseUrl, linkNoFollow, shortenUrls=false.
            '"relativní":/cesta a "telefon":tel:123 a "špatný":javascript:alert(1) a https://example.com/velmi/dlouha/cesta/k/souboru.html a mail@example.com',
            // Obrázky: imageBaseUrl, imagePattern, floatClasses, figure.
            '[* obrazek.jpg <] vlevo',
            "[* obrazek.jpg *]\n\n[* https://example.com/obrazek.jpg *]",
            // Fráze a phraseTags, včetně strong-emphasis a kombinování.
            '**tučné** //kurzíva// ***oboji*** **tučné //kurzíva//** ++vložené++ --smazané-- ^^horní^^ __dolní__ `kód` >>citace<< "zkratka"((vysvětlení))',
            // Zarovnání přes třídy.
            'odstavec .{text-align: center; vertical-align: top}',
            // Vodorovné čáry a jejich třídy.
            "---\n\n***",
            // Raw HTML podle htmlPolicy.
            '<div class="x" style="color:red">raw</div>',
            // HTML komentář se nepředává (passHtmlComments=false).
            "<!-- komentar -->\n\ntext",
            // Odsazení, baseIndent a lineWrap.
            '> citace s dostatečně dlouhým textem na zalomení řádku v HTML výstupu',
            // preserveSpaces.
            "```\n  předformátovaný   text\n```",
        ];

        foreach ($corpus as $text) {
            self::assertSame(
                $original->toHtml($text),
                $endpoint->render($text, $config, []),
                'Text: ' . $text,
            );
        }
    }

    public function testTwoTextareasKeepIndependentConfig(): void
    {
        $first = new Texy();
        $first->config->headingTop = 1;
        $first->urlPolicy->linkPattern = '~https?:~A';

        $second = new Texy();
        $second->config->headingTop = 3;
        $second->urlPolicy->linkPattern = null;

        $endpoint = new Endpoint(serverConfig: []);
        $text = "Nadpis\n======\n\n\"odkaz\":tel:123";

        $firstHtml = $endpoint->render($text, $this->transferredConfig($first), []);
        $secondHtml = $endpoint->render($text, $this->transferredConfig($second), []);

        self::assertStringContainsString('<h1', $firstHtml);
        self::assertStringContainsString('<h3', $secondHtml);
        self::assertStringNotContainsString('href="tel:123"', $firstHtml);
        self::assertStringContainsString('href="tel:123"', $secondHtml);
    }

    public function testInvalidUrlPatternIsErrorNotException(): void
    {
        $texy = new Texy();
        $messages = Config::apply($texy, [
            'urlPolicy' => ['linkPattern' => '~[invalid~A', 'imagePattern' => 42],
        ]);

        self::assertCount(2, $messages['error']);
        self::assertSame('INVALID_URL_POLICY_VALUE', $messages['error'][0]['code']);
        self::assertSame('pattern', $messages['error'][0]['params']['reason'] ?? null);
        self::assertNull($texy->urlPolicy->linkPattern);
        self::assertNull($texy->urlPolicy->imagePattern);
    }

    public function testTooLongUrlPatternIsRejected(): void
    {
        $texy = new Texy();
        $messages = Config::apply($texy, [
            'urlPolicy' => ['linkPattern' => '~' . str_repeat('a', 2000) . '~A'],
        ]);

        self::assertCount(1, $messages['error']);
        self::assertSame('pattern_length', $messages['error'][0]['params']['reason'] ?? null);
        self::assertNull($texy->urlPolicy->linkPattern);
    }

    public function testInvalidHtmlOutputValuesAreRejected(): void
    {
        $texy = new Texy();
        $messages = Config::apply($texy, [
            'htmlOutput' => [
                'imageParagraphTag' => 'div><script',
                'figureTag' => '',
                'baseIndent' => -1,
                'lineWrap' => '80',
                'preserveSpaces' => ['pre', 'x y'],
                'phraseTags' => ['strong' => 'b onclick=x'],
                'indent' => 'yes',
                'imageBasePath' => '/etc',
            ],
        ]);

        $codes = array_column($messages['error'], 'code');
        self::assertSame(
            array_fill(0, 7, 'INVALID_HTML_OUTPUT_VALUE'),
            $codes,
        );
        self::assertCount(1, $messages['warning']);
        self::assertSame('UNKNOWN_HTML_OUTPUT_OPTION', $messages['warning'][0]['code']);
        self::assertSame('div', $texy->htmlOutput->imageParagraphTag);
        self::assertNull($texy->htmlOutput->imageBasePath);
    }

    public function testInvalidConfigValuesAreRejected(): void
    {
        $texy = new Texy();
        $messages = Config::apply($texy, [
            'config' => [
                'headingBalancing' => 'sideways',
                'headingMoreMeansHigher' => 'yes',
                'locales' => ['xx' => ['quotes' => ['«', '»']]],
            ],
        ]);

        self::assertCount(3, $messages['error']);
        foreach ($messages['error'] as $error) {
            self::assertSame('INVALID_TEXY_CONFIG_VALUE', $error['code']);
        }
        self::assertSame(HeadingBalancing::Dynamic, $texy->config->headingBalancing);
    }

    public function testLocalesWithoutEffectiveLocaleAreNotApplied(): void
    {
        $texy = new Texy();
        $messages = Config::apply($texy, [
            'config' => [
                'locale' => 'cs',
                'locales' => ['xx' => ['quotes' => ['«', '»', '‹', '›']]],
            ],
        ]);

        self::assertNotSame([], $messages['error']);
        self::assertArrayHasKey('cs', $texy->config->locales);
        // Render nesmí spadnout na validaci Texy.
        self::assertStringContainsString('text', $texy->toHtml('text'));
    }

    public function testServerCapDoesNotAcceptNewFields(): void
    {
        $this->expectException(\InvalidArgumentException::class);
        Config::constrain([], ['urlPolicy' => ['linkPattern' => '~https?:~A']]);
    }

    public function testServerCapDoesNotAcceptNewConfigKeys(): void
    {
        $this->expectException(\InvalidArgumentException::class);
        Config::constrain([], ['config' => ['emoticons' => []]]);
    }
}
