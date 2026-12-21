# Publishing to the public directory

Texyla is installed with Composer, but part of the library must be reachable from the web: the JavaScript, the `texyla.png` image, the `toolbar.json` toolbar settings, the theme CSS, the icons, the flags and theme images, and the **endpoint** the editor calls for the preview. Copy them with one command:

```bash
vendor/bin/texyla publish
```

With no options, everything is written into **its own directory, `public/texyla/`**, next to `vendor/`. That guarantee applies only to the default target, though: with `--target` the command writes to the directory you name — for example, `--target=public` run from the application root writes the files directly into `public/`, not into `public/texyla/`. The only forbidden target is one that contains `vendor/` or the library directory, or is inside either of them. Besides the files in the target, the command also creates a lock file in the system temporary directory (see “Locking and atomicity” below).

## What it creates

```
public/texyla/
├── texyla.js                 the editor JavaScript (no source map reference)
├── texyla.png
├── toolbar.json              toolbar settings (you may edit it)
├── themes/<theme>/…          theme CSS, the icons in use, flags, and images
├── texyla-endpoint.php       the AJAX preview endpoint
└── .texyla-manifest.json     file fingerprints (for safe updates)
```

The endpoint is generated with the correct path to `vendor/autoload.php` for the place you publish to, and with the default request-body limit of 160 KiB = 163840 B (`TEXYLA_MAX_REQUEST_SIZE`). You adjust the limit and the ceiling settings (`TEXYLA_*`) right in it. The former `TEXYLA_MAX_INPUT_LENGTH` constant is no longer generated or used; in an older modified endpoint you can remove it, but its definition does no harm. The published copy of `texyla.js` has no trailing `//# sourceMappingURL=…` comment, because the source map is not published.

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
| `--target=DIR` or `--target DIR` | target directory (default `public/texyla` next to `vendor/`) |
| `--theme=NAME` | publish only this theme; repeatable (default all: `classic`, `light`, `modern`) |
| `--icon=NAME` | also publish this icon (e.g. `--icon=Cup`); repeatable |
| `--all-icons` | publish every icon of the selected themes, not only those in use |
| `--force` | also overwrite files you modified |
| `--check` | write nothing in the target; exit code 1 when the files are out of date |
| `--help`, `-h` | print the help and exit with code 0 |

The space form works for `--theme NAME` and `--icon NAME` as well. Repeated `--theme` and `--icon` accumulate; with a repeated `--target`, the last value wins.

The default target requires the `public/` directory next to `vendor/` to exist already; otherwise the command exits with code 2 and points you to `--target=DIR` (it creates the `texyla/` subdirectory itself). A relative `--target` is resolved against the current working directory (CWD), not against `vendor/` or the application root — in automation, run the command from a known directory or use an absolute path. On Windows, both the target and the project (`vendor/`) may live on a UNC network path (`\\server\share\…`); the share prefix is preserved, and the generated endpoint references the autoloader relative within the same share, or by absolute path otherwise.

A symlink of the target itself (or of its existing part) is followed: files are written to the resolved directory, and the `vendor/`/library ban is judged on the real path after resolving symlinks. A symlink inside the target on the path of a desired file (including the file itself, the manifest, the target's `toolbar.json`, or a `*.new` path), on the other hand, stops the publish with code 2 before anything is written in the target. The exception is an obsolete recorded file replaced by a symlink: it is kept (reported as “kept”), the link target is neither read nor deleted, and the publish exits with code 0. A symlinked directory on the path of a file to be deleted, however, stops the publish just like one on a desired file's path.

The same applies to wrong path types: a directory where a desired file, the manifest, or a conflicting `*.new` belongs, a file where a directory belongs, or a target that exists and is not a directory stops the publish with code 2 before the first write (including in `--check` mode). Non-canonical keys in the manifest (for example `./texyla.js`) are dropped and the manifest is rewritten in canonical form, so a planted key cannot delete freshly published files. When a recorded file cannot be deleted, the publish fails with an error and the manifest record stays, so the deletion is retried on the next publish.

## Icons

The `classic` theme contains hundreds of icons, but the toolbar uses only a few dozen. The command therefore publishes **only the icons that are actually used**:

- the icons in `toolbar.json` (both the one in the target, if you edited it, and the one shipped with the library),
- the icons the editor code refers to directly (`Texyla/config/required-icons.json`, for example `Error` or the headings),
- the icons from `--icon=NAME`.

“Used” means every icon listed in either `toolbar.json`, including icons of buttons you disabled (`enabled: false`) or removed in the target `toolbar.json` — as long as the button is in the library's `toolbar.json`, its icon keeps being published.

Language flags and theme images are always published (for the selected themes). A typical installation therefore has around 50 files instead of more than a thousand. To get a different icon, the most reliable way is to change `icon` in `toolbar.json` (it is kept permanently). With `--all-icons` every icon is published, but only from the selected themes — unselected themes are not added by it.

Validation differs by source:

- An unknown `--theme` and an unknown `--icon` both exit with code 2. The available themes are `classic`, `light`, and `modern`.
- `--icon` takes a bare name only and looks for the file `icons-svg/NAME.svg` in the published (selected) themes. So `--icon=Cup` finds `icons-svg/Cup.svg`, while `--icon=Cup.svg` looks for `icons-svg/Cup.svg.svg` and fails; so does an icon that exists only in an unselected theme (for example `--theme=light --icon=Cup`, because only `classic` has `Cup.svg`).
- An icon listed in `toolbar.json`, by contrast, is **not validated**: a typo or a nonexistent icon raises no error and no warning; the file is simply not published and will be missing in the editor.

## Options are not remembered

No option is stored anywhere — not even in the manifest. On every publish and every check you must repeat the same `--target`, `--theme`, `--icon`, and `--all-icons`. A narrower selection than last time removes previously published files that are no longer desired (unless you modified them): publishing without `--icon` deletes the previously added icon, `--theme=classic` after publishing all themes deletes `light` and `modern`, and publishing without `--all-icons` deletes the unused icons. A different `--target` is a different directory; the old target is left untouched.

That is why a bare `publish --check` in CI is not enough if you published with options: without them, the check compares against a different set of files and reports differences (code 1) even though the target is exactly what you published. CI needs the same command including the options, with `--check` added.

## How your changes are protected

The manifest `.texyla-manifest.json` is the single source of truth about what Texyla wrote into the target: it records the fingerprints (SHA-256) of the published files and of its own `*.new` conflicts. Of the previously published files, only recorded ones that are no longer desired and whose fingerprint is unchanged are deleted. Foreign files in the target that are not desired are not deleted, and foreign `*.new` files are neither overwritten nor deleted, not even with `--force` (the only exception is the old `*.tmp-*` cleanup below). A foreign file sitting right on a desired file's path behaves like your own modification: without `--force` it becomes a conflict, with `--force` it is overwritten.

For each desired file:

- Missing → it is created.
- Identical to the new version → it is not rewritten at all; even its modification time (mtime) is preserved, and the file counts as “unchanged”.
- Unchanged since the last publish (its fingerprint matches the manifest), or `--force` is given → it is overwritten.
- Otherwise (you modified it, or the manifest is missing or broken) → it is left as it is and the new version is saved next to it as `file.new`; the command reports it and exits with code 0.

When the manifest is missing or broken, the command cannot tell what you modified: every differing file is treated as modified (a broken manifest is also reported as a warning; a missing one is not). Identical files are re-recorded on publish and the manifest is recreated, but previously published files that are no longer desired are not deleted without a manifest — they are not recorded.

`*.new` files are handled with care:

- If a foreign (or user-modified) `file.new` with different content already exists, the new version is **not saved anywhere** — the foreign `.new` stays, the command prints a warning and the conflict, and the publish exits with code 0. You then have to obtain the new version another way, for example by moving the foreign `.new` aside and publishing again.
- Once you have merged the changes and the file is in order again, the `.new` file disappears on the next publish — but only Texyla's own, unmodified `.new`, recorded by fingerprint in the manifest. A foreign or modified `.new` stays and is reported as a warning.
- Obsolete recorded files that you modified (or that were replaced by a symlink) are not deleted; they are reported as “kept” and the publish exits with code 0.

`--force` therefore does not give you a clean slate: it overwrites modified desired files, but “kept” files, foreign files, and foreign `*.new` files remain, and the command exits with code 0. To empty the target completely, delete it by hand.

The manifest is written last, and only when the recorded files or conflicts change, or when it is missing. A mere change of the library version does not rewrite the manifest, so its `library` entry may be older than the installed version — do not treat it as proof of the version.

## Locking and atomicity

The whole publish runs under a lock outside the target directory. The lock file is `sys_get_temp_dir()/texyla-publish-<sha256>.lock`, where the fingerprint is the SHA-256 of the resolved target path (on Windows the path is lowercased before hashing). The lock file is not deleted afterwards, so it remains in the temporary directory.

- A normal publish takes the lock exclusively and non-blockingly: if a publish **or a check** (`--check`) of the same target is already running, the next publish fails immediately with code 2.
- `--check` takes the same lock shared: it waits for a running publish with no timeout, while creating and changing nothing in the target. Several checks of the same target can run at once. The check does create the lock in the temporary directory once the target has been validated, though, so “writes nothing” applies only to the target directory.
- When the lock cannot be created or used — an unwritable temporary directory, the lock file is a symlink, opening or locking fails — the command exits with code 2 and does not continue without synchronization.

Writes are atomic only at the level of a single file (a temporary file in the same directory plus a rename; on Windows possibly via a `*.bak-*` backup), so an interruption never leaves a broken target file. The publish as a whole is not atomic: an interruption or an error in the middle can leave some files new, some old, and the manifest unchanged. The next publish reconciles this from the manifest and the fingerprints.

Cleanup after an interruption follows exact rules:

- Temporary files matching the pattern `*.tmp-<12 hexadecimal characters>` and older than an hour are deleted — only during an actual publish, not during `--check`, and regardless of who created them. A foreign file with such a name in the target will therefore disappear after an hour.
- Backups matching `*.bak-<12 hexadecimal characters>` are never deleted automatically (they may be the only copy of the original content); a publish only warns about them.
- `--check` does not detect a missing or broken manifest (a broken one is only reported as a warning) nor leftover `*.tmp-*`, `*.bak-*`, or `*.new` files: if there are otherwise no differences and no conflicts, it exits with code 0 even when such leftovers sit in the target.

## Exit codes and output

| Code | Meaning |
| --- | --- |
| 0 | The publish ran (even with `*.new` conflicts, “kept” files, and warnings), `--check` found no differences, or the help was printed (`--help`/`-h`) |
| 1 | `--check` only: files would be created, overwritten, or deleted, or there are conflicts / “kept” files |
| 2 | A usage or runtime error: unknown command or option, a missing option value, an unknown theme or icon, a missing `public/` for the default target, a target in `vendor/` or the library, a symlink on a file's path, the lock (held, unwritable temp, symlink), an unreadable or unwritable file |

The `--force --check` combination is a preview of a forced publish: it writes nothing in the target, reports modified desired files as “would update” instead of conflicts, and exits with code 1 if anything would change. But “kept” files and foreign `*.new` files are not removed even by `--force`, so this preview does not promise a clean slate either.

The command's output is always in English, regardless of the documentation language. In the created, overwritten, and deleted groups it lists at most 8 files and summarizes the rest as “… and N more”; conflicts, “kept” files, and warnings are all listed. Error messages and the help also go to STDOUT, not STDERR — in CI, rely on the exit code rather than on redirecting the error output.

## Warning: files in the webroot

The target sits in the webroot, so the manifest `.texyla-manifest.json` and any `*.new`, `*.bak-*`, and `*.tmp-*` leftovers are typically downloadable over the web unless the server explicitly blocks dotfiles and these suffixes. The leading dot in the manifest's name is not protection. The manifest reveals the file list, their fingerprints, and the library version; `*.new`/`*.bak-*` copies of the endpoint can reveal the autoloader path and your `TEXYLA_*` settings. Configure the server to deny access to the manifest and to the `*.new`, `*.bak-*`, and `*.tmp-*` suffixes in the target, and verify it by requesting their URLs.

## Updating and version control

Run `publish` again after every library update so that the JavaScript, the endpoint, and the PHP stay on the same version. Publish updates the JavaScript and the endpoint together, which is also required by the JSON contract version: old JS sends version 1, which the new endpoint rejects, and new JS sends version 2, which the old endpoint rejects. Publish will not overwrite a modified endpoint – it saves the new version next to it as `texyla-endpoint.php.new` and you must merge it manually, otherwise the preview stops working after the update. Automate it in your application's `composer.json` — add the command, including all options, to both `post-install-cmd` (fresh install, CI, deploy) and `post-update-cmd`:

```json
"scripts": {
    "post-install-cmd": "vendor/bin/texyla publish",
    "post-update-cmd": "vendor/bin/texyla publish"
}
```

If you use options (for example `--theme=classic --icon=Cup`), they must appear in both scripts and in the CI check, which then looks like this:

```bash
vendor/bin/texyla publish --theme=classic --icon=Cup --check
```

Decide whether the published output belongs in version control, and stick to one model:

- **The output is generated on install/deploy:** put the target directory in `.gitignore` and publish through `post-install-cmd`/`post-update-cmd`.
- **The output is committed:** commit the whole target including the manifest (without it, the command cannot recognize your changes), and in CI run `publish … --check` with the same options against the committed target **before** any publish (for example after `composer install --no-scripts`); if `post-install-cmd` ran first, the publish would overwrite the stale output and a later check would no longer detect anything. `*.new`, `*.bak-*`, and `*.tmp-*` leftovers do not belong in version control — resolve them first.

Note that `--check` also reports your intentional modifications of published files (for example the endpoint limits or `toolbar.json`) as conflicts with code 1. As a green CI gate it therefore works only for a target without such modifications; otherwise read the check output and judge the conflicts by hand.

Do not mix the two models (for example committing the files but ignoring the manifest): the publish will then treat differing files as your modifications and create `*.new` files instead of overwriting them.
