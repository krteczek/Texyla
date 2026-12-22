# Kompatibilita PHP

Texyla vyžaduje **PHP 8.4 nebo novější** (`"php": ">=8.4"` v `composer.json`)
a Texy! 4 (`texy/texy ^4.0`). Žádné rozšíření PHP nad rámec toho, co
vyžaduje samotná Texy, Texyla nepotřebuje.

## Ověřené verze

| Verze PHP | Stav |
|---|---|
| 8.4 | Výchozí podporovaná verze; běží na ní CI (Ubuntu i Windows). |
| 8.5 | Kompatibilní, ověřeno spuštěním: celá testovací sada prošla bez deprecation a varování, statická analýza bez nálezů. |
| 8.6 | Kompatibilní podle omezeného ověření spuštěním (lint všech souborů, statická analýza, render přes endpoint se shodným výstupem jako na 8.5) a kontroly kódu proti deprecacím a změnám chování 8.6. Celá testovací sada na 8.6 zatím neběžela. |

Kontrola kódu proti deprecacím PHP 8.5 i 8.6 nenašla v Texyle žádný výskyt
a žádná závislost novější verze neblokuje.

## Co ověřeno nebylo

- **Windows na PHP 8.5 a 8.6** – ověření proběhlo na Linuxu; Windows
  v CI zatím běží jen na PHP 8.4.
- **Rozšíření intl na PHP 8.5 a 8.6** – lokální ověření proběhlo bez něj;
  v CI se intl instaluje pro PHP 8.4.
- **Celá testovací sada na PHP 8.6** – viz tabulka výše.

Jakmile CI poběží i na PHP 8.5 a 8.6, tato stránka se aktualizuje podle
jejích výsledků.
