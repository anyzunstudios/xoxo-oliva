# Installation and updates

## Compatibility

- Google Chrome / Chromium 120 or later, Manifest V3. Tested on Chrome 159 on macOS.
- Firefox 128 or later, Manifest V3, temporary installation. Tested on Firefox 162 on macOS.

## Chrome recommended installation

Download the versioned Chrome ZIP from the repository's download table. Extract it to a permanent directory, open `chrome://extensions`, turn on Developer mode, select **Load unpacked**, and choose the directory containing `manifest.json`. Pin xoxo-oliva if desired. Reload pages opened before installation. Chrome's local extension permissions cover HTTP(S) pages to permit ad blocking and cosmetic filtering.

The CRX supplied in `dist` is an alternative locally packed CRX, signed with a dedicated local packaging key. Consumer Chrome on Windows and macOS requires Chrome Web Store signing for a directly installed CRX; use the ZIP and developer mode for this alpha. Linux and managed deployment may support the CRX according to the browser's policies. See [Chrome's installation methods](https://developer.chrome.com/docs/extensions/how-to/distribute/install-extensions).

## Firefox installation

Open `about:debugging#/runtime/this-firefox`, choose **Load Temporary Add-on**, and select the downloaded `.xpi` or `manifest.json` in an unpacked Firefox build. The add-on is unsigned, and a temporary Firefox add-on is removed on restart. A permanent public installation of an add-on on standard Firefox requires Mozilla signing. This repository does not claim Mozilla approval. See [Mozilla signing and distribution](https://extensionworkshop.com/documentation/publish/signing-and-distribution-overview/).

Firefox's request-match debug events depend on the browser preference `extensions.dnr.feedback`. This is optional and intended for diagnostics; the network filter remains active without it. Chrome debug match reporting is available for unpacked extensions. Cosmetic and YouTube diagnostic counters use the extension's local events.

## Updating

Back up the existing source directory if you use the unpacked Chrome edition. Extract the new build to the original location if you want to retain the local extension identity and settings; use the extension management page to reload it. The Chrome manifest includes the public packaging key used by the 0.3.4 reference build to preserve its extension identity. Earlier builds with a different key or no key may have a different identity. Firefox temporary installations can be replaced by selecting the new XPI. Old settings are merged with current defaults, and imported filters and translations are separate local settings. Reload existing pages to renew the early YouTube script. A previously loaded early hook is restored by page reload, not by unregistering future injection alone.

If a site breaks, pause protection for that site and reload. The **Recover playback** action turns off the YouTube-specific metadata, skip, and seek interventions and reloads the current tab.

To uninstall, remove the extension through your browser's extension management page. Local stored data is handled by the browser's extension removal lifecycle.
