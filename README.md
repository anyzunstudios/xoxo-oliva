<p align="center">
  <img src="extension/icons/icon128.png" width="112" height="112" alt="xoxo-oliva icon">
</p>

<h1 align="center">xoxo-oliva</h1>
<p align="center">A local-first ad and tracker blocker for Chrome and Firefox.</p>
<p align="center"><strong>v0.3.5-alpha</strong> · Manifest V3 · 6 languages</p>

## Download

| Browser | Package | How to install |
|---|---|---|
| Chrome / Chromium | [Download ZIP](https://raw.githubusercontent.com/anyzunstudios/xoxo-oliva/main/dist/xoxo-oliva_Chrome_v0.3.5-alpha.zip) | Extract and load unpacked |
| Chrome / Chromium (Linux or managed deployment) | [Download CRX](https://raw.githubusercontent.com/anyzunstudios/xoxo-oliva/main/dist/xoxo-oliva_Chrome_v0.3.5-alpha.crx) | Locally packed CRX; browser policy applies |
| Firefox | [**Install in Firefox**](https://anyzunstudios.github.io/xoxo-oliva/dist/xoxo-oliva_Firefox_v0.3.5-alpha.xpi) · [Download XPI](https://raw.githubusercontent.com/anyzunstudios/xoxo-oliva/main/dist/xoxo-oliva_Firefox_v0.3.5-alpha.xpi) | Direct installation in Firefox or manual installation from a signed XPI |

[SHA-256 checksums](https://raw.githubusercontent.com/anyzunstudios/xoxo-oliva/main/dist/SHA256SUMS.txt) · [Installation guide](docs/INSTALLATION.md) · [Translation template](https://raw.githubusercontent.com/anyzunstudios/xoxo-oliva/main/translations/template.json)

The Chrome ZIP is the recommended manual installation format. The Firefox XPI is digitally signed by Mozilla and supports permanent installation in standard Firefox. The CRX is locally signed, not Chrome Web Store signed. See the [official Chrome distribution guidance](https://developer.chrome.com/docs/extensions/how-to/distribute) and [Mozilla add-on signing guidance](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/What_next).

## Features

- **Network advertising protection:** built-in EasyList, EasyList Spanish, ABP Anti-Circumvention compatible rules, and a small set of curated domains. Enabled by default.
- **Privacy:** independent EasyPrivacy protection and local aggregate statistics.
- **Cosmetic filtering:** hides known ad elements while preserving the page structure. Works with built-in and imported selectors.
- **YouTube filtering:** experimental initial player response, JSON, fetch and XHR metadata filtering; cosmetic selectors, auto-skip controls, and an optional guarded seek fallback.
- **Filter packs and subscriptions:** import local JSON data packages and domain/hosts/compatible ABP text lists from a file or HTTPS URL, including raw GitHub links. Toggle groups independently, refresh URL lists on demand, or remove imported packs.
- **Exceptions:** pause on a website, customize blocked domains, or import blocklists and allowlists.
- **Multilingual UI:** English (US) by default, Spanish, French, German, Japanese and Simplified Chinese. Download a JSON translation template, import your own translation locally, and select it instantly.
- **Request inspector:** opt-in, bounded session events for troubleshooting.

Built-in declarative network rules total **15,002** in this release. Cosmetic selectors are compiled separately. Network-rule limits apply across the imported packs rather than to the entire browser profile.

## Quick start

### Chrome

1. Download the ZIP, extract it to a permanent folder, and open `chrome://extensions`.
2. Turn on **Developer mode** and select **Load unpacked**.
3. Choose the extracted folder containing `manifest.json`. Pin xoxo-oliva to the toolbar.
4. Reload open websites, including YouTube.

### Firefox

1. Open this repository in desktop Firefox and click [**Install in Firefox**](https://anyzunstudios.github.io/xoxo-oliva/dist/xoxo-oliva_Firefox_v0.3.5-alpha.xpi).
2. Allow the installation request and confirm **Add** in the Firefox prompt.
3. Pin or open xoxo-oliva. The add-on remains installed when Firefox restarts. Reload websites after changing protection settings.

For manual installation, [download the signed XPI](https://raw.githubusercontent.com/anyzunstudios/xoxo-oliva/main/dist/xoxo-oliva_Firefox_v0.3.5-alpha.xpi), open `about:addons`, and choose **Install Add-on From File…** from the gear menu. See the [installation guide](docs/INSTALLATION.md) for details.

## Managing filter packs

Open the popup → **Settings** → **Filter packs & lists**.

| Input | What to do |
|---|---|
| Local JSON pack | Choose the `.json` file and select **Import file**. |
| Text blocklist | Choose **Blocklist**, select a hosts/domain/ABP `.txt` file, then import. |
| Text allowlist | Choose **Allowlist**, select the file or URL, then import. |
| Remote list | Paste an HTTPS URL and select **Import URL**. GitHub `blob` links are converted to their raw content URL. |

Example open-source list URL (use the real raw file rather than a repository home page):

```text
https://raw.githubusercontent.com/StevenBlack/hosts/master/hosts
```

Import only data you trust and are entitled to use. URL-based imports are downloaded as data with no cookies or credentials, and can be refreshed manually. No imported JavaScript is executed. Imports are stored on your own browser; there is no server upload and no analytics. See [Filter format and limits](docs/FILTERS.md) for precise supported syntax, JSON schema, privacy, rule priority and examples.

## Languages and translations

Open **Settings → Language** to switch between:

| Language | Locale |
|---|---|
| English (US) | `en-US` |
| Español | `es` |
| Français | `fr` |
| Deutsch | `de` |
| 日本語 | `ja` |
| 简体中文 | `zh-CN` |

Choose **Download translation template**, replace the language name, BCP 47 locale and message strings, then import the JSON file. Your custom translation is applied locally. Missing message keys fall back to English; preserve the `{count}`, `{rules}`, `{css}` and `{domain}` placeholders where they appear. You can also contribute a translation using the catalog format in [`translations/template.json`](translations/template.json) and open a pull request. Read [Translation guide](docs/TRANSLATIONS.md).

## YouTube protection

The experimental engine filters known player ad fields while preserving streaming data and normal video details. Auto-skip only attempts visible skip controls. Some advertisements are served inside shared video streams, and player behavior can change. If playback fails, choose **Recover playback** or pause protection on the site and reload. The seek fallback is off by default. Metadata and skip counters measure filter activity, not confirmed advertisements prevented. See [Architecture](docs/ARCHITECTURE.md) and [Validation](docs/VALIDATION.md).

## Privacy and permissions

The extension operates locally. It accesses HTTP(S) pages to apply its rules, optional inspection, and player scripts. Only user-selected list URLs are fetched. The inspector stores up to 500 bounded request events containing destination hostname and category, and numeric YouTube diagnostics. It does not collect full request URLs, headers, cookies, or response bodies. See [Privacy and permissions](docs/PRIVACY.md).

## Build and contribute

The source includes the filter converter, compressed upstream snapshots, browser-specific build script and translations. Generated rule files and the Firefox build are assembled locally in the development build directory; the downloadable release packages already contain them. Python 3.9+ and Node.js 18+ are sufficient to build and run the core tests.

```sh
python3 scripts/package.py
node --test tests/*.test.js
```

For browser smoke tests and packaging instructions see [Development](docs/DEVELOPMENT.md). For third-party filter attribution and licenses, see [Third-party notices](THIRD_PARTY_NOTICES.md). Imported private filter packs are intentionally kept separate from this public repository.

## Support

Report issues through [GitHub Issues](https://github.com/anyzunstudios/xoxo-oliva/issues) with your browser version, affected site, and redacted diagnostic details. Help improve the project by submitting bug reports, reproducible tests, or translated UI catalogs.

---

<p align="center">Copyright © 2026 Julio J. Baena · <a href="https://www.aend-tech.com">www.aend-tech.com</a></p>
