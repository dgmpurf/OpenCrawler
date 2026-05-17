from __future__ import annotations

import ipaddress
import json
import os
from dataclasses import dataclass
from pathlib import Path
from typing import Any
from urllib.parse import urlparse


DEFAULT_MAX_URLS = 3
DEFAULT_TIMEOUT_MS = 15000
DEFAULT_DELAY_MS = 1500
DEFAULT_API_BASE_URL = "http://127.0.0.1:8787"

BLOCKED_HOSTNAMES = {
    "localhost",
    "local",
    "internal",
    "metadata.google.internal",
}


@dataclass(frozen=True)
class LiveSmokeConfig:
    enabled: bool
    max_urls: int
    timeout_ms: int
    delay_ms: int
    allow_browser_rendering: bool
    api_base_url: str


def _parse_int(value: str | None, default: int, minimum: int, maximum: int) -> int:
    try:
        parsed = int(str(value or "").strip())
    except ValueError:
        return default
    if parsed < minimum:
        return minimum
    if parsed > maximum:
        return maximum
    return parsed


def _parse_bool(value: str | None, default: bool = False) -> bool:
    if value is None:
        return default
    return str(value).strip().lower() in {"1", "true", "yes", "on"}


def is_live_enabled() -> bool:
    return os.environ.get("OPENCRAWLER_LIVE_TEST") == "1"


def skip_reason() -> str:
    return "OPENCRAWLER_LIVE_TEST is not 1; live smoke tests are skipped by default."


def get_live_config() -> LiveSmokeConfig:
    return LiveSmokeConfig(
        enabled=is_live_enabled(),
        max_urls=_parse_int(os.environ.get("OPENCRAWLER_LIVE_MAX_URLS"), DEFAULT_MAX_URLS, 1, 10),
        timeout_ms=_parse_int(os.environ.get("OPENCRAWLER_LIVE_TIMEOUT_MS"), DEFAULT_TIMEOUT_MS, 1000, 60000),
        delay_ms=_parse_int(os.environ.get("OPENCRAWLER_LIVE_DELAY_MS"), DEFAULT_DELAY_MS, 0, 10000),
        allow_browser_rendering=_parse_bool(os.environ.get("OPENCRAWLER_LIVE_ALLOW_BROWSER_RENDERING"), False),
        api_base_url=(os.environ.get("OPENCRAWLER_LIVE_API_BASE_URL") or DEFAULT_API_BASE_URL).rstrip("/"),
    )


def is_safe_public_url(url: str) -> bool:
    parsed = urlparse(str(url or "").strip())
    if parsed.scheme not in {"http", "https"}:
        return False
    hostname = (parsed.hostname or "").strip().lower().rstrip(".")
    if not hostname:
        return False
    if hostname in BLOCKED_HOSTNAMES:
        return False
    if hostname.endswith(".localhost") or hostname.endswith(".local") or hostname.endswith(".internal"):
        return False
    try:
        address = ipaddress.ip_address(hostname)
    except ValueError:
        return True
    return not (
        address.is_private
        or address.is_loopback
        or address.is_link_local
        or address.is_multicast
        or address.is_unspecified
        or address.is_reserved
    )


def load_live_targets(path: str | Path | None = None) -> dict[str, list[dict[str, Any]]]:
    target_path = Path(path) if path else Path(__file__).with_name("live_targets.json")
    with target_path.open("r", encoding="utf-8") as handle:
        data = json.load(handle)
    if not isinstance(data, dict):
        raise ValueError("live target file must contain a JSON object")
    normalized: dict[str, list[dict[str, Any]]] = {}
    for group, items in data.items():
        if not isinstance(items, list):
            normalized[group] = []
            continue
        normalized[group] = [item for item in items if isinstance(item, dict) and is_safe_public_url(str(item.get("url", "")))]
    return normalized


def iter_target_urls(targets: dict[str, list[dict[str, Any]]]) -> list[str]:
    urls: list[str] = []
    for items in targets.values():
        for item in items:
            url = str(item.get("url", "")).strip()
            if url:
                urls.append(url)
    return urls


def select_targets(group: str, targets: dict[str, list[dict[str, Any]]], config: LiveSmokeConfig) -> list[dict[str, Any]]:
    return list(targets.get(group, []))[: config.max_urls]
