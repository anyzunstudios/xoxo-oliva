# Third-party notices and filter data

The original xoxo-oliva application code, integration, and branding are copyrighted by Julio J. Baena. The following filter data is distributed separately under its respective upstream licenses. No license is imposed on those data files by the application's copyright notice.

| Source | Attribution | License | Source files |
|---|---|---|---|
| EasyList | The EasyList authors | [CC BY-SA 3.0](licenses/CC-BY-SA-3.0.txt), selected from the upstream dual licensing | `filter-sources/easylist.txt.gz` |
| EasyList Spanish | EasyList Spanish maintainers and contributors | [CC BY-SA 3.0](licenses/CC-BY-SA-3.0.txt), as referenced in the upstream header | `filter-sources/easylistspanish.txt.gz` |
| EasyPrivacy | The EasyList authors | [CC BY-SA 3.0](licenses/CC-BY-SA-3.0.txt) | `filter-sources/easyprivacy.txt.gz` |
| ABP Anti-Circumvention | eyeo GmbH and ABP filters contributors | [GNU GPL v3](licenses/GPL-3.0.txt) | `filter-sources/anti-circumvention.txt.gz` |

- [EasyList official site and licenses](https://easylist.to/pages/licence.html)
- [EasyList](https://easylist.to/easylist/easylist.txt), [EasyPrivacy](https://easylist.to/easylist/easyprivacy.txt), [EasyList Spanish](https://easylist-downloads.adblockplus.org/easylistspanish.txt)
- [ABP Anti-Circumvention source repository](https://gitlab.com/eyeo/anti-cv/abp-filters-anti-cv) and [distributed filter list](https://easylist-downloads.adblockplus.org/abp-filters-anti-cv.txt)

The filter compiler transforms supported network rules into declarativeNetRequest JSON and supported element-hiding entries into local CSS selector data. Generated EasyList/Spanish and EasyPrivacy data retain the CC BY-SA terms. The separately generated advanced network and cosmetic data retain GPLv3. Corresponding unmodified upstream snapshots, compressed for storage, and the conversion source are included in this repository. `docs/FILTER_BUILD.json` identifies the source versions, SHA-256 digests of the decompressed inputs, and conversion results. Unsupported rule syntax is skipped; no remote scriptlets or executable plug-ins are included in the public package.

Imported filter packs and remote list content are obtained at the user's discretion and stored locally. Users must respect the license of each additional list. Private packs are not redistributed as part of this repository.

Copyright © 2026 Julio J. Baena · [aend-tech.com](https://www.aend-tech.com).
