# Generic Public Mode Audit

Phase 22 audits and hardens OpenCrawler's allowed real crawling path: generic public web pages, public news/article adapters, RSS/Atom, sitemap discovery, and public HTML extraction. It does not enable real Bilibili or other high-risk platform modes.

## Scope

- `generic_web` public HTML extraction.
- `the_paper` public article extraction.
- `jiemian` public article extraction.
- Map/discovery via sitemap, robots sitemap entries, RSS/Atom links, anchors, canonical links, and OpenGraph URLs.
- RSS/Atom and sitemap ingestion into crawl seeds.
- Content Extraction v2 with JSON-LD, OpenGraph, selector profiles, readability, boilerplate cleaning, and quality scoring.
- Cache, deduplication, fingerprints, politeness, retry, rate limiting, observability, and debug reports.

## Current strengths

- `generic_web` is the safe public-mode owner for public pages and map-to-crawl seed generation.
- URL safety checks block localhost, private network ranges, non-HTTP protocols, malformed URLs, and obvious internal hostnames before fetch or render paths.
- Content Extraction v2 supports JSON-LD Article/NewsArticle/BlogPosting, OpenGraph, Twitter metadata, canonical URL, language, readability-style fallback, boilerplate cleaning, and quality scoring.
- RSS/Atom and sitemap parsers normalize feed items and sitemap entries into seed-ready records without live network tests.
- Cache and dedupe layers normalize URLs, remove tracking params, fingerprint content/comments, merge duplicate seed sources, and avoid repeated work.
- Politeness defaults serialize same-host requests, cap concurrency/retries, respect Retry-After, and track host cooldown metadata.
- Observability normalizes errors, warnings, and crawl events while sanitizing sensitive metadata.
- Fixture benchmark coverage now groups `generic_web`, `the_paper`, `jiemian`, RSS, Atom, and sitemap under `public_mode`.

## Known gaps

- Public HTML extraction remains heuristic and can miss highly dynamic or unusual article templates.
- Optional browser rendering is disabled by default and may be unavailable without local browser dependencies.
- `the_paper` and `jiemian` are detail-only public article adapters; comments are intentionally unsupported.
- Discovery classification is heuristic and may label unfamiliar URLs as `unknown` until profiles are improved.
- Live smoke tests remain manual and disabled by default, so fixture benchmarks are the default regression signal.
- Benchmark trend history is not persisted beyond local reports and compact snapshots.

## Safe public-mode limitations

- No login, cookies, saved browser profile, QR login, captcha bypass, proxy rotation, stealth plugins, anti-bot evasion, private-data scraping, or credential collection is allowed.
- High-risk social platform real modes do not inherit generic public mode automatically.
- Bilibili official API mode remains contract-only and disabled.
- Real platform modes require readiness review, explicit implementation, and opt-in validation before becoming selectable.

## Next hardening targets

- Add more synthetic fixture layouts for public articles with unusual but safe markup.
- Expand selector profile coverage for public news/article sources only where public access is safe.
- Feed extraction quality, cache hit/miss, dedupe, politeness, and observability metadata into local debug UI previews.
- Add benchmark trend reporting once local reports become useful for adapter regression tracking.
- Keep live smoke tests manual, small, safe, and disabled unless explicitly requested.

## Phase 23 public news adapter expansion

36Kr and Huxiu were added as public-safe article detail adapters. They extend the generic public-mode hardening track with site-specific selector profiles, synthetic public-mode fixtures, benchmark entries, readiness metadata, and API-visible adapter metadata. Comments, login, cookies, captcha bypass, proxy rotation, anti-bot evasion, private-data scraping, and high-risk platform real modes remain out of scope.

## Phase 26 quality review

The public adapter quality review confirms all current public-safe adapters have registry coverage, readiness metadata, profiles, synthetic fixtures, tests, and benchmark expected outputs.

Known follow-up:
- Generic benchmark fixtures still produce three quality-borderline warnings.
- Newer public news adapters still need compact benchmark snapshots after output review.
