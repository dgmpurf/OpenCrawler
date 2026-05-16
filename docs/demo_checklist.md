# Demo Checklist

## Bilibili mock crawl preview

Use this checklist for local demos only.

- Start the local API/frontend stack.
- Open the frontend Crawl tab.
- Confirm Bilibili appears as mock-enabled.
- Confirm the UI says: "Bilibili is currently mock-only. Real official API mode is planned but not enabled."
- Confirm real Bilibili mode is visibly unavailable.
- Start the Bilibili mock crawl.
- Confirm the frontend calls `/api/v1/crawl/start` with `platforms: ["bilibili"]`.
- Confirm `GET /api/v1/adapters/bilibili` reports `mode: mock` and safety metadata.
- Confirm mock RawPost rows render with title, text, user, time, platform, mode, and engagement fields.
- Confirm mock RawComment rows render with text, user, time, likes, replies, platform, mode, and post linkage where present.
- Confirm developer metadata shows `platform=bilibili`, `mode=mock`, `real_mode_available=false`, and `official_api_planned=true`.

Do not demo:

- Real Bilibili API crawling.
- Login, cookies, captcha solving, proxy rotation, or anti-bot evasion.
- GitHub Actions CI.

## Demo: Bilibili mock crawl

Steps:

- Start the backend locally.
- Start the frontend locally.
- Open the Crawl page.
- Select platform: Bilibili.
- Confirm Bilibili is marked mock-enabled.
- Confirm real mode is unavailable and official API mode is planned.
- Start crawl.
- Verify the request uses `/api/v1/crawl/start`.
- Verify the request body includes `platforms: ["bilibili"]`.
- Verify `GET /api/v1/adapters/bilibili` is available and reports `mode=mock`.
- Verify mock posts are shown.
- Verify mock comments are shown.
- Verify metadata shows `platform=bilibili`.
- Verify metadata shows `mode=mock`.
- Verify metadata shows `real_mode_available=false`.
- Verify metadata shows `official_api_planned=true`.
- Verify no credentials are required.
- Verify no real Bilibili API calls are made.

Expected result:

- Crawl completes successfully.
- Mock posts and comments appear in normalized format.
- The UI clearly states Bilibili is mock-only.
- Real Bilibili crawling is not implied or enabled.

## Demo: Platform task model smoke check

- Confirm adapter task capabilities are visible and aligned with the registry.
- Confirm `bilibili` is `mock` and `real_mode_available=false`.
- Confirm generic web exposes `generic_web` and `detail`.
- Confirm `the-paper` and `jiemian` expose `detail` only.
- Confirm `reddit` and `weibo` expose `comments` only.
- Confirm unsupported task requests return a safe failure result.
