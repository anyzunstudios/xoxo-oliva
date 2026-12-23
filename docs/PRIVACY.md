# Privacy and permissions

xoxo-oliva is a local-first browser extension. There is no account, analytics, remote execution or required backend. Built-in rules are packaged. User-imported list URLs are fetched explicitly, with credentials omitted, when the user imports or refreshes them. User translation files are parsed as JSON and stored locally.

| Permission | Purpose |
|---|---|
| `declarativeNetRequest` | Applies packaged and user-imported network rules. |
| `declarativeNetRequestFeedback` | Optional debug-only matched-rule statistics and diagnostic events. |
| `storage` | Local settings, aggregate counters, imported data and translation preferences; session inspector buffer. |
| `webRequest` | Observes completion/error events only when diagnostic inspector is enabled. |
| `tabs` | Determines the active site, reloads affected pages and enables site-specific filtering. |
| `scripting` | Registers the early YouTube page-world filter. |
| HTTP(S) host permissions | Applies the local cosmetic filter and allows explicit user-requested list downloads. |

Persistent storage contains settings, imported filters and translations, lifetime aggregate counts and user-configured list URLs. The opt-in inspector holds the last 500 events in session storage: timestamps, tab numbers, destination hostname, event type and rule identifiers. Full request URLs, headers, request/response bodies and cookies are not retained. The YouTube filter processes recognized player metadata in page memory and reports numeric counts only. Pages can spoof diagnostic postMessage counts, which is why the counts are diagnostic indicators rather than proof of ads blocked.

Changing settings, translations, or filter packs does not send telemetry to the project. Removing a filter pack or custom translation removes its stored data. Turning off the inspector clears its buffer. Exported diagnostics may include domains and timestamps; review before sharing.
