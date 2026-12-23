# Build, test and package

Install Python 3.9+ and Node.js 18+. No npm dependencies are required for the browser extension. The filter snapshots are gzip-compressed upstream text in `filter-sources/` to keep the repository smaller.

```sh
python3 scripts/package.py
node --test tests/*.test.js
```

`package.py` generates the five static rule sets and cosmetic data in `extension/`, creates `extension-firefox/` from the same source, and writes the Chrome ZIP, unsigned Firefox XPI and SHA-256 checksums to `dist/`. The source repository intentionally excludes the generated browser build and generated rule files; run the build before loading a development copy. The published downloads contain all required generated files.

To repack Chrome CRX, use Chrome's Extensions page **Pack extension** on the built `extension/` folder, or the appropriate Chrome CLI `--pack-extension` option. Use the same previously generated packaging key for future self-signed CRX builds. Never commit or distribute the private PEM key. Normal Chrome distribution on Windows/macOS requires Chrome Web Store signing. Firefox release signing is managed separately by Mozilla AMO; the XPI generated here is an unsigned development package.

## Browser smoke tests

```sh
node tests/chrome-smoke.mjs
```

Set `CHROME_BINARY` if Chrome is not in the default path. `TEST_REMOTE_LIST` optionally exercises a real HTTPS list download. `LOCAL_FILTER_PACK` can point to an authorized private JSON pack to test a local import; that file remains outside this repository.

For Firefox tests (optional Selenium and geckodriver dependencies):

```sh
python3 tests/firefox-smoke.py
```

Use `FIREFOX_BINARY` to specify another Firefox executable. The test uses a disposable browser profile and installs a temporary XPI. It validates dynamic registration, local list import, Spanish UI and cosmetic hiding using an HTTP test fixture. It does not change the user's normal browser profile or signature settings.

## Update the built-in lists

Replace the corresponding `filter-sources/*.txt.gz` with a gzip-compressed UTF-8 list from its documented upstream URL, then run `scripts/package.py` and inspect `docs/FILTER_BUILD.json` for counts and failures. The compiler also accepts an uncompressed `.txt` alongside a snapshot for local development. Update the source attribution and license notices if adopting a new list. External user-selected subscriptions can be refreshed from the UI without rebuilding the extension.
