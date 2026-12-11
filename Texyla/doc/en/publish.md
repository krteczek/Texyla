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
├── themes/<theme>/…          theme CSS, icons, and images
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
| `--force` | also overwrite files you modified |
| `--check` | write nothing; exit code 1 when the files are out of date |

## How your changes are protected

A file is overwritten only when it is missing, identical, or unchanged since the last publish (by the fingerprint in the manifest). Otherwise it is left as it is and the new version is saved next to it as `file.new`; the command reports it and exits with 0. When you have merged the changes, the `.new` file disappears on the next publish. Files the library no longer ships (for example a removed theme) are deleted only when you have not modified them.

The target must not contain, or be inside, `vendor/` or the library.

## Updating

Run `publish` again after every library update so that the JavaScript, the endpoint, and the PHP stay on the same version. Automate it in your application's `composer.json`:

```json
"scripts": {
    "post-update-cmd": "vendor/bin/texyla publish"
}
```

In your application's CI, `vendor/bin/texyla publish --check` is enough.
