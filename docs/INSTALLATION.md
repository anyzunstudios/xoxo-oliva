# Installation and updates

## Compatibility

- Google Chrome / Chromium 120 or later, Manifest V3. Tested on Chrome 159 on macOS.
- Firefox 128 or later, Manifest V3, Mozilla-signed XPI for permanent installation. Tested on Firefox 162 on macOS.

## Chrome recommended installation

Download the versioned Chrome ZIP from the repository's download table. Extract it to a permanent directory, open `chrome://extensions`, turn on Developer mode, select **Load unpacked**, and choose the directory containing `manifest.json`. Pin xoxo-oliva if desired. Reload pages opened before installation. Chrome's local extension permissions cover HTTP(S) pages to permit ad blocking and cosmetic filtering.

The CRX supplied in `dist` is an alternative locally packed CRX, signed with a dedicated local packaging key. Consumer Chrome on Windows and macOS requires Chrome Web Store signing for a directly installed CRX; use the ZIP and developer mode for this alpha. Linux and managed deployment may support the CRX according to the browser's policies. See [Chrome's installation methods](https://developer.chrome.com/docs/extensions/how-to/distribute/install-extensions).

## Firefox installation

In desktop Firefox, open the [**Install in Firefox**](https://anyzunstudios.github.io/xoxo-oliva/install/firefox.html) page and click its **Install in Firefox** button. Allow the installation request and confirm **Add**. Use a normal click on the installation button to initiate the browser’s installation prompt. The project’s GitHub Pages site serves the signed package with the `application/x-xpinstall` media type required for direct installation.

For manual installation, [download the signed `.xpi`](https://raw.githubusercontent.com/anyzunstudios/xoxo-oliva/main/dist/xoxo-oliva_Firefox_v0.3.5-alpha.xpi), open `about:addons`, select **Extensions**, click the gear icon, choose **Install Add-on From File…**, and select the downloaded XPI. Confirm the installation. The signed release is installed permanently and remains available after browser restarts. Mozilla signature verification remains enabled. See [Mozilla’s self-distribution guide](https://extensionworkshop.com/documentation/publish/self-distribution/).

Firefox's request-match debug events depend on the browser preference `extensions.dnr.feedback`. This is optional and intended for diagnostics; the network filter remains active without it. Chrome debug match reporting is available for unpacked extensions. Cosmetic and YouTube diagnostic counters use the extension's local events.

## Updating

Back up the existing source directory if you use the unpacked Chrome edition. Extract the new build to the original location if you want to retain the local extension identity and settings; use the extension management page to reload it. The Chrome manifest includes the public packaging key used by the 0.3.4 reference build to preserve its extension identity. Earlier builds with a different key or no key may have a different identity. Firefox installations can be updated by installing a newer signed XPI. Old settings are merged with current defaults, and imported filters and translations are separate local settings. Reload existing pages to renew the early YouTube script. A previously loaded early hook is restored by page reload, not by unregistering future injection alone.

If a site breaks, pause protection for that site and reload. The **Recover playback** action turns off the YouTube-specific metadata, skip, and seek interventions and reloads the current tab.

To uninstall, remove the extension through your browser's extension management page. Local stored data is handled by the browser's extension removal lifecycle.
