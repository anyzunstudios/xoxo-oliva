# Validation — 0.3.5-alpha cross-browser build

Environment: Chrome 159.0.8154.113 and Firefox 162.0.2 on macOS arm64; Node.js 26.13.0; Python 3.12.10. Browser tests ran in temporary profiles.

- 21 Node tests passed: rule planning, YouTube metadata fixtures, DOM fallback and diagnostics, worker storage, import validation and syntax, URL normalization, translation completeness and placeholder validation.
- Chrome loaded all five static rule sets, registered the early YouTube engine and matched advertising requests, including `/youtubei/v1/player/ad_break`. A sample normal video-stream URL did not match a blocking rule.
- Chrome hid known, built-in list and imported fixture elements, restored them when paused, and honored site exceptions and custom domain rules. A private compatible data pack was imported locally in its entirety (1,173 and 1,824 rules in separate groups); both group settings applied and the pack was removable. That data is not included in the repository.
- Chrome imported a real public GitHub hosts list using HTTPS (16 grouped rules), switched to Japanese UI, and applied an imported custom Italian message. The six built-in catalogs each cover all 128 message keys and preserve required placeholders.
- Firefox installed the generated XPI temporarily, registered the MAIN-world script, imported a local list, switched to Spanish UI, and hid known, built-in and imported test ad elements while retaining normal fixture content.
- The Chrome CRX was packed with the existing reference release signing identity. Its private key is not published. The 0.3.4-alpha popup layout is retained, and all three interface version labels were updated. The published Firefox XPI is now Mozilla signed.

A subsequent test installed the Mozilla-signed Firefox 0.3.5 XPI in a disposable Firefox 162.0.2 profile as a non-temporary add-on with signature verification required. Firefox reported the add-on active, signed, and permanently installed, and its settings page loaded. The signed XPI contains the same application files as the original build, with equivalent manifest JSON plus Mozilla signature metadata.

Live YouTube metadata filtering and ad behavior are experimental. The earlier Chrome prototype observed metadata fields removed from real pages; the present smoke tests verify matching rules, filter mechanisms and UI, and do not establish ad-free sustained playback. Firefox and Chrome variants were tested on the browser versions above, not every supported minimum version or every operating system.
