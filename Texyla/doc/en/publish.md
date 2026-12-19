# Publishing to the public directory

Texyla is installed with Composer, but part of the library must be reachable from the web: the JavaScript, the theme CSS, the icons, and the **endpoint** the editor calls for the preview. Copy them with one command:

```bash
vendor/bin/texyla publish
```

Everything is written into **its own directory, `public/texyla/`**. The command never writes outside it, so it cannot overwrite your application's files (for example a generic `assets/` directory).

## What it creates

```
public/texyla/
├── texyla.js                 the editor JavaScript
├── texyla.png
├── toolbar.json              toolbar settings (you may edit it)
├── themes/<theme>/…          theme CSS, the icons in use, flags, and images
├── texyla-endpoint.php       the AJAX preview endpoint
└── .texyla-manifest.json     file fingerprints (for safe updates)
```

The endpoint is generated with the correct path to `vendor/autoload.php` for the place you publish to. You adjust the input limits and the ceiling settings (`TEXYLA_*`) right in it.

In your editor template, use:

```php
$attributes = (new Texyla\Editor())->getAttributes(
    $texy,
    '/texyla/texyla-endpoint.php',  // endpoint URL
    assetsBaseUrl: '/texyla',       // where texyla.js and themes/ live
);
```

## Options

| Option | Meaning |
| --- | --- |
| `--target=DIR` | target directory (default `public/texyla` next to `vendor/`) |
| `--theme=NAME` | publish only this theme; repeatable (default all) |
| `--icon=NAME` | also publish this icon (e.g. `--icon=Cup`); repeatable |
| `--all-icons` | publish every icon, not only those in use |
| `--force` | also overwrite files you modified |
| `--check` | write nothing; exit code 1 when the files are out of date |

## Icons

The `classic` theme contains hundreds of icons, but the toolbar uses only a few dozen. The command therefore publishes **only the icons that are actually used**:

- the icons in `toolbar.json` (both the one in the target, if you edited it, and the one shipped with the library),
- the icons the editor code refers to directly (`Texyla/config/required-icons.json`, for example `Error` or the headings),
- the icons from `--icon=NAME`.

Language flags and theme images are always published. A typical installation therefore has around 50 files instead of more than a thousand. To get a different icon, the most reliable way is to change `icon` in `toolbar.json` (it is kept permanently). `--icon` is **not remembered**: the next publish without it removes the icon, so add it to `post-update-cmd` as well. With `--all-icons` everything is published.

## How your changes are protected

A file is overwritten only when it is missing, identical, or unchanged since the last publish (by the fingerprint in the manifest). Otherwise it is left as it is and the new version is saved next to it as `file.new`; the command reports it and exits with 0. When you have merged the changes, the `.new` file disappears on the next publish. Files the library no longer ships (for example a removed theme) are deleted only when you have not modified them.

The target must not contain, or be inside, `vendor/` or the library; this is judged on the real path after resolving symlinks, and nothing is written or deleted through a symlink inside the target. Foreign `*.new` files are neither overwritten nor deleted. Writes are atomic, so an interruption never leaves a broken file; the manifest is written last and the next publish reconciles it. Temporary files left by an interruption are cleaned up after an hour, and any `*.bak-*` backup is kept and reported as a warning. The whole publish runs under an exclusive lock outside the target directory (a file in the system temporary directory, named by a hash of the target path); a concurrent publish to the same target fails immediately, and `publish --check` takes the same lock shared, so it waits for a running publish while creating and changing nothing in the target.

## Updating

Run `publish` again after every library update so that the JavaScript, the endpoint, and the PHP stay on the same version. Automate it in your application's `composer.json`:

```json
"scripts": {
    "post-update-cmd": "vendor/bin/texyla publish"
}
```

In your application's CI, `vendor/bin/texyla publish --check` is enough.
