# License strategy

OpenCrawler uses a commercial-friendly dual-license strategy:

- Community license: AGPL-3.0-or-later
- Commercial license: separate proprietary/commercial license by written agreement

This strategy keeps the public project usable for community, research, and open
source work while giving commercial users a path to closed-source products,
proprietary SaaS, hosted crawler services, and enterprise deployments that do not
want AGPL obligations.

## Why AGPL-3.0-or-later

OpenCrawler is crawler infrastructure that can be deployed as a network service.
AGPL-3.0-or-later protects the community path by requiring source availability
for modified network-service deployments covered by the AGPL.

## Why a commercial license exists

Some organizations need to embed crawler infrastructure into proprietary
products or operate it as a closed-source hosted service. Those users should use
a separate commercial agreement instead of relying on the AGPL community license.

Commercial users should contact msjpurf@gmail.com.

COMMERCIAL-LICENSE.md is not itself a license grant. Commercial rights are only
granted by a separate signed agreement.

## Contributor expectations

Contributors should assume new OpenCrawler-owned additions are intended for the
same dual-license model unless a maintainer says otherwise.

Do not add source-level SPDX headers to files that may be copied from upstream
MIT projects until attribution and license boundaries have been reviewed. For new
OpenCrawler-owned files, the preferred SPDX expression is:

```text
SPDX-License-Identifier: AGPL-3.0-or-later OR LicenseRef-OpenCrawler-Commercial
```

## Preserve third-party attribution

OpenCrawler may contain or derive from MIT-licensed OpenClaw code or ideas. Keep
OpenClaw attribution in NOTICE.md, THIRD_PARTY_LICENSES.md, and preserved license
files. Do not delete upstream notices from source files or docs without review.

## Adding third-party code safely

Before adding third-party code, generated assets, fixtures, or documentation:

- verify the original license
- preserve all required notices
- check compatibility with AGPL-3.0-or-later and the commercial licensing plan
- avoid GPL/AGPL-incompatible dependencies without review
- avoid non-commercial, source-available, field-of-use restricted, or unclear licenses
- avoid copying code from reference projects unless review confirms the license permits it
- prefer synthetic fixtures over copied article text, comments, user data, or platform content

## Project safety reminders

License cleanup does not change crawler runtime behavior. It does not enable real
platform APIs, credentials, cookies, login flows, captcha solving, proxy
rotation, anti-bot evasion, private-data scraping, Sentigraph integration, or
GitHub Actions CI.

## Legal-review TODOs

- Confirm copyright ownership and contributor assignment/licensing expectations.
- Verify exact upstream OpenClaw notices and preserve them verbatim.
- Audit npm dependency licenses before commercial distribution.
- Draft a real commercial license agreement before offering paid commercial rights.
- Review whether any retained source files need per-file MIT attribution headers.
