# MediaCrawler Reference Audit

This document records an architecture-level review of
[NanmiCoder/MediaCrawler](https://github.com/NanmiCoder/MediaCrawler) for
OpenCrawler planning.

Scope: concept review only. No MediaCrawler source code is copied, imported,
vendored, translated, or adapted into OpenCrawler.

## Source boundary

Reviewed public reference materials:

- Repository: https://github.com/NanmiCoder/MediaCrawler
- License: https://github.com/NanmiCoder/MediaCrawler/blob/main/LICENSE
- README: https://github.com/NanmiCoder/MediaCrawler/blob/main/README.md

## License and safety boundary

MediaCrawler is published under **NON-COMMERCIAL LEARNING LICENSE 1.1**.

OpenCrawler policy for this reference:

- Do not copy MediaCrawler code into OpenCrawler.
- Do not vendor MediaCrawler modules, fixtures, selectors, browser scripts, or
  implementation details.
- Do not use MediaCrawler code for commercial purposes without permission from
  its copyright owner.
- Only architecture-level learning is allowed.
- Treat MediaCrawler's login, cookie, QR login, CDP browser login state, proxy
  pool, captcha, and anti-detection features as explicitly out of scope for
  OpenCrawler's safe public crawling mode.
- OpenCrawler avoids code-level reuse and does not build derivative scraping logic
  from MediaCrawler.

OpenCrawler must remain public-web-first:

- no login scraping
- no cookie-based private session scraping
- no captcha solving
- no proxy rotation
- no anti-bot evasion
- no private-data scraping
- no private-network access

## High-level platform coverage

MediaCrawler presents itself as a multi-platform self-media crawler. Its README
lists support for major Chinese social/content platforms, including:

- Xiaohongshu / XHS
- Douyin
- Kuaishou
- Bilibili
- Weibo
- Tieba
- Zhihu

OpenCrawler should not mirror these implementations. The useful architectural
idea is that each platform is isolated behind a platform-specific module and a
shared task vocabulary.

## Crawler task types

MediaCrawler describes these broad crawl modes:

- `search`: keyword search across a platform.
- `detail`: crawl one or more specified post, note, video, or article IDs.
- `creator`: crawl content from a creator or author homepage.
- `comments`: fetch comments for a target content item.

It also advertises second-level comments. OpenCrawler should model this as
nested comments with stable parent-child relationships, while keeping unsafe
credentialed collection out of scope.

## Platform module structure

The reference project uses a platform-oriented design: each website/platform has
dedicated crawler logic while sharing common concepts such as configuration,
storage, task type, and output data.

OpenCrawler's safe extraction from this idea:

- Keep each platform behind an adapter.
- Avoid platform-specific branches in the main crawl loop.
- Require capability metadata before a platform becomes selectable.
- Keep public content extraction, comment extraction, and future search/creator
  tasks as explicit adapter capabilities.
- Keep unsafe modes disabled rather than hidden.

## Storage options

MediaCrawler documents several persistence targets, including CSV, JSON, JSONL,
Excel, SQLite, and MySQL.

OpenCrawler should keep a simpler public-safe storage boundary:

- local JSON / JSONL run storage for raw crawl output
- export JSONL for downstream processing
- no database requirement by default
- database support only as a future explicit storage adapter

## WebUI and API idea

MediaCrawler includes a local WebUI/API control surface for configuring crawler
tasks, viewing run state/logs, previewing data, and exporting results.

OpenCrawler already has a local API and frontend preview flow. The safe takeaway
is to keep UI/API orchestration separate from platform implementation:

- UI selects platforms and task types.
- API validates request safety.
- Registry resolves platform adapters.
- Runner produces normalized records.
- Storage/export layers persist or transform results.

## Data model concepts

Useful conceptual entities:

- platform
- task type
- target URL or platform ID
- post/note/video/article detail
- creator profile
- top-level comment
- nested reply
- engagement metrics
- crawl metadata
- storage/export format

OpenCrawler should express these through normalized records such as:

- `RawPost`
- `RawComment`
- `ContentResult`
- `CommentResult`
- export records for downstream systems

## Comment and nested comment handling

MediaCrawler's platform matrix distinguishes second-level comment support. The
safe OpenCrawler model should support nested comments without requiring private
sessions:

- Preserve top-level comments and replies.
- Store `parentCommentId` for flattened exports.
- Keep nested `replies` when adapters naturally return hierarchy.
- Record source platform, mode, and safety metadata.
- Do not add login, cookie, QR, or browser-state collection to get more replies.

## Configuration style

MediaCrawler uses explicit runtime configuration for platform, login mode, crawl
type, comments, storage, and related crawl settings.

OpenCrawler should use a safer configuration model:

- platform selection is explicit
- task type is explicit
- mock/public/disabled modes are visible
- credentials are not required for safe public crawling
- unsafe fields are rejected by API validation
- platform capabilities decide what the UI can select

## OpenCrawler architecture takeaways

Allowed takeaways:

- Platform adapters should advertise capabilities.
- Task vocabulary should be shared across adapters.
- Comments need a first-class nested model.
- UI/API should use platform capability metadata.
- Storage/export should be independent from crawling.
- Mock mode is useful for platform workflow demos before real public support.

Disallowed takeaways:

- no source-code copying
- no browser login state import
- no QR login flows
- no cookie scraping
- no proxy-pool mode
- no anti-detection logic
- no commercial reuse of restricted code
