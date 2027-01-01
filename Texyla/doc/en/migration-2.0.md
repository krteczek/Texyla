# Migrating from 1.x to 2.0

Texyla 2.0 arrives shortly after 1.0, yet it is a major version. The reason
is simple: several changes are incompatible, so the upgrade must not happen
by itself during a routine `composer update`. Anyone with a `^1.0` constraint
in `composer.json` stays on 1.0.1; only those who deliberately rewrite the
constraint move to 2.0.

## What breaks

- **The preview JSON contract is version 2.** Old JavaScript with the new
  endpoint, and new JavaScript with the old endpoint, do not work together.
  Both sides are updated together by the `publish` command; a hand-edited
  endpoint must be merged with the new version saved next to it as `*.new`.
- **There is only one size limit.** The separate text-length limit
  (`TEXYLA_MAX_INPUT_LENGTH`) was removed. The endpoint's only limit is the
  request body size, 80 KiB by default in the generated endpoint
  (`TEXYLA_MAX_REQUEST_SIZE`). An older generated endpoint that defines
  `TEXYLA_MAX_INPUT_LENGTH` keeps working — the constant is simply not read.
  The size of the application's database field is guarded purely on the
  client by the editor's byte counter (`$maxBytes` /
  `data-texyla-max-bytes`); it is never sent to the endpoint. After the
  transferred configuration (about 4 KB with a default Texy), roughly
  75 KB of the body limit remains for the text itself: a 65535 B field
  usually fits, but longer texts are refused by the preview. The limit
  can be raised (`TEXYLA_MAX_REQUEST_SIZE`), only together with a
  proportionally higher `memory_limit` (processing dense markup costs
  roughly 1 MB of memory per 1 KB of input).
- **Emoticons have their own server-side file.** The emoticon map is no
  longer part of the transferred configuration. It lives in
  `texyla-emoticons.json` in the same external directory as
  `texyla-security.json`; the endpoint takes the map from there for the
  preview, and the application loads the same map through
  `Config::loadEmoticons()` for its own rendering. The client never sends
  the map and cannot influence it.
- **The default interface language is English.** Without `data-lang`, the
  editor now speaks English instead of Czech. Czech sites set
  `data-lang="cs"` (via PHP `language: 'cs'`) explicitly.
- **Themes were renamed.** The `default` theme is now `light`, the
  `classic1` theme is gone, and `classic` is the default theme. Anyone
  setting the theme by name must update the name; anyone not setting it
  will now see the `classic` look instead of the former `default`.
- **The toolbar button list is in `toolbar.json`** instead of the former
  `button-map.json`. The file is published into the target and the host may
  edit it.
- **The published file layout** follows the default target `public/texyla/`,
  and `publish` copies only the icons actually used. Assets copied by hand
  from 1.x must be replaced with the output of the `publish` command.
- **Invalid server configuration is a deployment error.** An existing but
  invalid `texyla-security.json` (likewise `texyla-emoticons.json`) is no
  longer silently ignored — the endpoint returns HTTP 500. The same applies
  to keys that are not allowed in the server cap, such as `htmlOutput` or
  `emoticons`, and to a scheme outside the `url-schemes.json` registry in
  the cap's `urlPolicy` section.
- **Structural limits of the transferred configuration.** Values that would
  fail during rendering or allocate huge amounts of memory are rejected by
  the preview: `baseIndent` at most 100 and `hyphenationWordLimit` at most
  65535. A host instance with a higher value does not transfer through the
  contract, even if the application's own rendering handles it.
- **`urlPolicy` carries scheme lists, not patterns.** The contract shape is
  `"urlPolicy": {"linkSchemes": [...], "imageSchemes": [...]}` and no
  client regex runs on the endpoint. A list may contain only schemes from
  the `url-schemes.json` registry (links `http`, `https`, `ftp`, `ftps`,
  `mailto`, `tel`, `sms`, `geo`; images `http`, `https`). An empty list
  means no scheme, so an instance without a pattern set lets no schemes
  through in the preview — set a scheme-list pattern on the instance
  (`~https?:|mailto:~A`); `Config::extract()` converts it to a list. A
  pattern that does not convert (another shape, a scheme outside the
  registry) gives an empty list and an `unsupported-url-policy` warning;
  the host page does not crash. The server cap now carries a
  `"urlPolicy": {"linkSchemes": [...], "imageSchemes": [...]}` section and
  the client's list is intersected with it; when the section is missing,
  the shipped default schemes apply (links `http`, `https`, `ftp`,
  `mailto`; images `http`, `https`). Broadening past the cap requires
  editing `texyla-security.json` on the server.

## The application's PHP side

The upgrade is not only about assets and the endpoint. The application's PHP
code that calls Texyla needs a pass too:

- **`Editor::getAttributes()` has a new default theme and new parameters.**
  The default value of `$theme` is now `'classic'` instead of `'default'`.
  After `$assetsVersion`, new optional parameters were added: `$language`,
  `$languageSwitch`, `$toolbar`, `$maxBytes`, and `$languages`. Positional
  calls up to `$assetsVersion` keep working; for Czech, however, you must now
  pass `language: 'cs'`, otherwise the editor speaks English.
- **The `Endpoint` constructor's third parameter changed.** In 1.x the third
  positional parameter was the server-side ceiling (`?array $serverConfig`);
  in 2.0 the third parameter is the request context
  (`RequestContext $context`), the ceiling is fourth, followed by the
  emoticon map. Anyone constructing the endpoint by hand and passing the
  ceiling positionally must switch to named arguments, for example
  `new Endpoint(serverConfig: $cap)`. The endpoint generated by `publish`
  handles this itself. The `render()` method only gained optional
  `$serverConfig` and `$emoticons` parameters; existing calls keep working.
- **`SecurityConfiguration::getMaxInputLength()` is gone**, together with the
  separate text-length limit. `getMaxRequestSize()` and `shouldLogErrors()`
  remain.
- **The `TEXYLA_ENTRY` constant is no longer needed.** The entry guards of
  the internal PHP files were removed; protection rests on the files living
  outside the public webroot. Defining the constant in the application is
  harmless but does nothing.
- **The shape of the extracted configuration changed.** `Config::extract()`
  now also returns the top-level `urlPolicy` and `htmlOutput` blocks, and
  the emoticon map is not part of the configuration. An application that
  stored the extracted configuration or assembled it by hand must have it
  regenerated; a hand-assembled 1.x-shaped configuration will not pass the
  preview.
- **The application's own rendering and emoticons.** So that the
  application's rendering shows the same emoticons as the preview, load the
  map via `Config::loadEmoticons()` and set it on your Texy instance.
  Without that, emoticons in the application and the preview may differ.

## How to upgrade

1. Update the package:

   ```bash
   composer require texyla/texyla:^2.0
   ```

2. Publish the assets and the endpoint again:

   ```bash
   vendor/bin/texyla publish
   ```

   Publish never overwrites files you edited; it saves the new version next
   to them as `*.new`. Merging the endpoint is mandatory, otherwise the
   preview will not work because of contract version 2.

   An interrupted or failed publish can leave a mixed generation of assets
   (some files new, some old, the manifest unchanged); individual files
   are not broken. Run the same command again with the same options, check
   and merge any `*.new` conflicts, and use `--force` only after that
   check — it also overwrites your modifications of desired files. See
   [Publishing](publish.md) for details.

3. Update the application's PHP side as described in the previous section,
   and check the settings affected by the changes:
   - the interface language (`data-lang`), if you rely on Czech,
   - the theme name, if you set one,
   - a custom button list — move it into `toolbar.json`,
   - emoticons — if you use a custom map, store it in
     `texyla-emoticons.json` and load it in the application's rendering via
     `Config::loadEmoticons()`,
   - limits — if you set `TEXYLA_MAX_INPUT_LENGTH`, replace it with a field
     size check in the application, optionally with the editor's byte
     counter,
   - the server files — `texyla-security.json` and `texyla-emoticons.json`
     must be valid, otherwise the endpoint returns HTTP 500,
   - custom buttons with icons outside `toolbar.json` — publish copies only
     the icons actually used, so add further ones with `--icon=NAME`, or
     publish all of them with `--all-icons`.

4. Verify the preview in a browser. `vendor/bin/texyla publish --check`
   additionally verifies that the published files match the installed
   version.

## What's new

The upgrade is not only about incompatibility. Version 2.0 also brings:

- the `vendor/bin/texyla publish` command with a manifest, protection of
  edited files, and publishing of only the icons actually used,
- three themes, `classic`, `light`, and `modern` (modern including a dark
  mode),
- complete and faithful transfer of the Texy! 4 configuration to the
  endpoint, including `urlPolicy` and `htmlOutput`, so the preview matches
  the application's rendering,
- interface localization and language packs `lang/<code>.json` — a further
  language is added with a single file, without a new package release,
- a byte counter based on the application's database field size,
- many audit fixes: preview timeout, preservation of the native undo
  history, focus handling in dialogs, atomic writes during publishing, and
  more.

The full list of changes is in the changelog.
