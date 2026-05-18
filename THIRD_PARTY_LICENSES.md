# Third-party licenses and attribution

This file records known third-party license boundaries for OpenCrawler.

## OpenClaw

- Project: OpenClaw
- URL: https://github.com/openclaw/openclaw
- License: MIT
- Preserved license text: third_party_licenses/OpenClaw-MIT-LICENSE.txt
- Required notice: preserve the upstream copyright notice and permission notice
  in all copies or substantial portions of the derived material.

Current preserved upstream notice from the original root LICENSE:

```text
MIT License

Copyright (c) 2025 Peter Steinberger
```

TODO: verify the exact upstream OpenClaw copyright notice and preserve any
additional upstream notices verbatim before commercial distribution or license
review sign-off.

## npm dependencies

OpenCrawler uses npm dependencies listed in package.json and locked by the local
package manager lockfile. Dependency licenses should be audited separately before
commercial distribution, SaaS deployment, or enterprise redistribution.

Do not add GPL/AGPL-incompatible dependencies or dependencies with non-commercial,
field-of-use, source-available, or restricted terms without review.

## Reference projects

- Firecrawl: architecture reference only. No code is copied unless a future
  license audit proves otherwise.
- MediaCrawler: architecture reference only. MediaCrawler is not copied,
  imported, vendored, or embedded.

## Contributor guidance

When adding third-party source code, fixtures, docs, generated files, or design
assets:

- record the source and license before merging
- preserve required notices verbatim
- avoid copying code from restricted or unclear licenses
- use synthetic fixtures instead of copied article or platform content
- never commit credentials, API keys, cookies, tokens, or private data
