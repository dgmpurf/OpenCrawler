from __future__ import annotations

import json
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

import pytest

from .live_config import get_live_config, is_live_enabled, load_live_targets, select_targets, skip_reason


pytestmark = pytest.mark.skipif(not is_live_enabled(), reason=skip_reason())


CONFIG = get_live_config()
TARGETS = load_live_targets()


def _headers() -> dict[str, str]:
    headers = {"Content-Type": "application/json"}
    api_key = __import__("os").environ.get("OPENCRAWLER_LIVE_API_KEY")
    if api_key:
        headers["x-opencrawler-api-key"] = api_key
    return headers


def _request_json(path: str, method: str = "GET", payload: dict | None = None) -> tuple[int, dict]:
    url = f"{CONFIG.api_base_url}{path}"
    data = None if payload is None else json.dumps(payload).encode("utf-8")
    request = Request(url, method=method, data=data, headers=_headers())
    try:
        with urlopen(request, timeout=CONFIG.timeout_ms / 1000) as response:
            raw = response.read().decode("utf-8")
            return response.status, json.loads(raw or "{}")
    except HTTPError as error:
        raw = error.read().decode("utf-8")
        return error.code, json.loads(raw or "{}")
    except URLError as error:
        pytest.skip(f"local OpenCrawler API is unavailable at {CONFIG.api_base_url}: {error.reason}")


def _first_target(group: str) -> dict:
    targets = select_targets(group, TARGETS, CONFIG)
    if not targets:
        pytest.skip(f"no safe live targets configured for {group}")
    return targets[0]


def test_health_if_local_api_is_running() -> None:
    status, payload = _request_json("/health")
    assert status == 200
    assert payload["ok"] is True
    assert payload["service"] == "opencrawler"


def test_generic_public_extraction_live_fetch() -> None:
    target = _first_target("pages")
    status, payload = _request_json(
        "/api/v1/extract/preview",
        method="POST",
        payload={
            "url": target["url"],
            "use_live_fetch": True,
        },
    )
    assert status == 200
    assert payload["ok"] is True
    assert "article" in payload
    assert "extraction" in payload
    time.sleep(CONFIG.delay_ms / 1000)


def test_map_discovery_public_target() -> None:
    target = _first_target("pages")
    query = urlencode(
        {
            "url": target["url"],
            "max_urls": CONFIG.max_urls,
            "include_external": "false",
            "include_feeds": "true",
            "include_sitemaps": "true",
        },
    )
    status, payload = _request_json(f"/api/v1/map?{query}")
    assert status == 200
    assert payload["ok"] is True
    assert isinstance(payload.get("discovered"), list)
    assert "counts" in payload
    time.sleep(CONFIG.delay_ms / 1000)


def test_feed_and_sitemap_targets_are_safe_when_configured() -> None:
    assert select_targets("feeds", TARGETS, CONFIG)
    assert select_targets("sitemaps", TARGETS, CONFIG)


def test_optional_browser_rendering_preview_when_enabled() -> None:
    if not CONFIG.allow_browser_rendering:
        pytest.skip("OPENCRAWLER_LIVE_ALLOW_BROWSER_RENDERING is not true.")
    target = _first_target("browser_rendering")
    status, payload = _request_json(
        "/api/v1/render/preview",
        method="POST",
        payload={
            "url": target["url"],
            "use_browser_rendering": True,
            "timeout_ms": CONFIG.timeout_ms,
            "capture_screenshot": False,
        },
    )
    if status == 404 or payload.get("error", {}).get("code") == "BROWSER_RENDERER_UNAVAILABLE":
        pytest.skip("browser renderer endpoint is unavailable in this local build.")
    assert status == 200
    assert payload["ok"] is True
    assert "render" in payload
