# Filter lists and data-only packs

The public build ships original curated rules, EasyList, EasyList Spanish, EasyPrivacy and a compatible subset of ABP Anti-Circumvention. These data are enabled through the master network and cosmetic switches. Generated resource counts and unsupported syntax counts are recorded in [FILTER_BUILD.json](FILTER_BUILD.json).

## Add external lists

In **Settings → Filter packs & lists** select Blocklist or Allowlist, then import a local UTF-8 `.txt`, `.list`, `.hosts` or a JSON filter pack. For a remote source, paste its direct HTTPS URL and select **Import URL**. Links of the form `https://github.com/owner/repo/blob/main/list.txt` are converted into raw GitHub links. URLs are downloaded with no browser cookies or credentials, using a bounded response stream. Refresh is manual; the previous pack remains active if a refresh fails. Remote files are interpreted as data rather than executable code.

Text format examples:

```text
! Comment
ads.example.com
0.0.0.0 tracking.example.com
||banner.example.net^$image,third-party
@@||allowed.example.net^$script
example.org##.banner-ad
example.org#@#.allowed-banner
```

Plain domain and hosts entries match the destination domain and its subdomains for browser subresource requests. Selecting Allowlist creates rules that permit matching destinations; an allowed destination does not automatically pause the whole page. Use Allowed sites for a complete site exception. ABP `@@` explicitly allows requests even during a blocklist import; supported `$document` exceptions apply to frames. Standard element selectors (`##` and `#@#`) are processed in the cosmetic layer. The interpreter supports a conservative subset of ABP URL and resource-type filters, party and domain constraints, and match-case. Unsupported syntax, scriptlets, redirects, procedural selectors and arbitrary executable code are skipped or rejected. The result displays the number of skipped lines. Lists that block many domains can interfere with services; disable an imported group and reload to diagnose.

## JSON plug-in format

A filter pack is a versioned JSON data package. It does not contain a module, remote JavaScript, or extension permissions. Example:

```json
{
  "schema": 1,
  "type": "xoxo-oliva-filter-pack",
  "name": "Example filters",
  "groups": [
    {
      "name": "Example advertising",
      "enabled": true,
      "rules": [
        {
          "action": { "type": "block" },
          "condition": {
            "requestDomains": ["ads.example.com"],
            "resourceTypes": ["script", "image", "sub_frame"]
          }
        }
      ],
      "cosmetic": {
        "hide": { "example.org": [".ad-container"] },
        "exceptions": {},
        "genericOff": [],
        "allOff": []
      }
    }
  ]
}
```

Groups can be enabled independently. Rules use constrained Chrome/Firefox DNR-shaped actions (`block`, `allow`, `allowAllRequests`) and safe condition fields. Rule IDs and priorities are assigned by the extension. Cosmetic keys are hostname scopes (`*` for generic) and selectors; an entry `[".selector", ["excluded.example"]]` restricts the selector to nonexcluded hosts. `genericOff` and `allOff` list site scopes that disable generic or all cosmetic rules respectively. Braces and procedural or executable selectors are disallowed. See `extension/src/filter-packs.js` for validation. To make a pack, save the sample as UTF-8 `.json` and replace the example rules.

### Rule limits and precedence

- Up to 24 stored packs, 10 groups per pack, 4,500 imported network rules in total, and 8 MB total serialized imported data. Exact-domain patterns are grouped to use fewer dynamic rules.
- Top-level navigation is never blocked by an imported block rule. Imported allow rules and built-in exceptions have priority 10; imported block rules and built-in block rules have priority 1. User-defined additional blocked domains use priority 20, and site allowlisting overrides them at priority 100.
- Disabling the main protection switch or network switch disables the imported network rules. The cosmetic switch governs their CSS data.
- Each import is validated before its rules are installed. A failed operation restores the previous rule set. If the browser rejects an unsupported rule, edit the pack or use a compatible subset. No imported list has access to extension privileges or browser credentials.

## Responsible sharing

Only redistribute lists you have the right to redistribute. Respect the attribution and license of each source; keep any local private pack separate. The public application's licenses and filter data provenance are in [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md).
