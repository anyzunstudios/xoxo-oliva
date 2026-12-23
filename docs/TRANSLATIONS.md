# UI localization

English (US) is the default language for the extension's UI. Spanish, French, German, Japanese and Simplified Chinese are included. Users can change the language in Settings without reinstalling. The extension's native manifest description uses the browser locale; the application's internal UI uses the language selected in Settings.

## Create a local translation

1. Download [translations/template.json](../translations/template.json) or select **Download translation template** in Settings.
2. Edit the UTF-8 JSON with a text editor. Set `locale` to a valid BCP 47 identifier such as `it-IT` and `name` to the display name of the language.
3. Translate the values in `messages`; keep the keys unchanged. For messages containing `{count}`, `{rules}`, `{css}` or `{domain}`, preserve those placeholders. Do not insert HTML, JavaScript or markup.
4. Open **Settings → Language → Import translation** and choose the JSON file. The extension validates the structure and placeholders, stores the catalog locally, and selects it. Missing keys use English. The language can be selected again from the language dropdown or removed using **Remove custom translation**.

Example partial translation:

```json
{
  "schema": 1,
  "locale": "it-IT",
  "name": "Italiano",
  "messages": { "settings": "Impostazioni", "save": "Salva impostazioni" }
}
```

Strings are inserted as text; translations cannot execute code. A custom file must be below 256 KB. Unknown keys and missing placeholders in supplied values are rejected. Only one custom translation is stored at a time; import another file to replace it.

## Contribute a built-in language

Use the complete English catalog in `extension/locales/en-US.json` and the template, then add a locale JSON file under `extension/locales/`. Update `LANGUAGES` in `extension/ui/i18n.js` and add a corresponding `_locales/<locale>/messages.json` for the native description. Native locale folder names use underscores when required (for example `zh_CN`). If your contribution corrects an existing language, update the corresponding JSON directly. Run `node --test tests/*.test.js` to check key coverage and placeholders. Inspect popup, options and inspector; test long strings and a narrow popup. Open a pull request with the translated files and the locale name. Custom language files can be installed locally without sending them to any service.
