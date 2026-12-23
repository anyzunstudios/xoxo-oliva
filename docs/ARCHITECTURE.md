# Architecture

The same dependency-free source builds Chrome and Firefox Manifest V3 extensions. Chrome uses a service worker; Firefox uses a nonpersistent ES module background page. The background layer serializes operations, validates settings and filter imports, updates dynamic and static rules, and registers a YouTube MAIN-world script. The isolated-world content script installs local CSS and explicit reversible cosmetic selectors, manages skip controls, and sends bounded numeric diagnostics.

- `extension/src/core.js` contains settings validation, static rule planning, and the YouTube registration plan.
- `extension/src/worker.js` is the privileged background layer. Only extension UI pages can mutate settings or filter packs; content messages are restricted to diagnostics and the current tab's top hostname for iframe exceptions.
- `extension/src/filter-packs.js` defines the validated data-pack format, dynamic rule assignment, plain-text/ABP interpretation, URL imports and limits.
- `extension/src/content.js` uses constructable stylesheets for built-in and imported selectors and restores explicit DOM modifications upon disabling protection. Exceptions are checked on both the frame and top-page hostname.
- `extension/src/youtube-main.js` observes known initial/bootstrap/player responses, JSON parsing, fetch and XHR. It removes recognized ad metadata fields without intentionally modifying normal streaming data. Page-world code has no access to privileged extension APIs.
- `extension/ui/` includes the popup, settings, inspector, and a local localization layer. English is the required fallback. User-catalog strings are only used as text, never interpreted as markup or code.
- `scripts/build-filters.py` converts compressed upstream list snapshots into generated DNR data and selectors. `scripts/build-firefox.py` generates the Firefox manifest variant. `scripts/package.py` produces the local-install browser artifacts.

Static filters are grouped to reduce browser rule count. Imported group rules are assigned a separate dynamic ID range and merged with custom domain and site allowlist rules in a single dynamic rule update. Pack changes roll back the previous rule plan on failure. Imported rule priorities prevent list data from bypassing the explicit site-allowlist priority. The advanced filter list includes only representable network and ordinary CSS rules; procedural and executable syntax is excluded.

This alpha remains experimental for YouTube. Ordinary skip attempts are bounded; optional seek requires a stable distinct media source, visible ad state and valid seek range. Full-page reload is necessary to restore early page-world hooks after a change. The project keeps compatibility with the earlier xoxo-oliva 0.3.0-alpha settings where possible.
