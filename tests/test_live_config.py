from __future__ import annotations

from tests.live.live_config import get_live_config, is_safe_public_url, iter_target_urls, load_live_targets


def test_live_config_defaults_are_safe(monkeypatch) -> None:
    monkeypatch.delenv("OPENCRAWLER_LIVE_TEST", raising=False)
    monkeypatch.delenv("OPENCRAWLER_LIVE_MAX_URLS", raising=False)
    monkeypatch.delenv("OPENCRAWLER_LIVE_TIMEOUT_MS", raising=False)
    monkeypatch.delenv("OPENCRAWLER_LIVE_DELAY_MS", raising=False)
    monkeypatch.delenv("OPENCRAWLER_LIVE_ALLOW_BROWSER_RENDERING", raising=False)
    config = get_live_config()
    assert config.enabled is False
    assert config.max_urls == 3
    assert config.timeout_ms == 15000
    assert config.delay_ms == 1500
    assert config.allow_browser_rendering is False


def test_unsafe_live_targets_are_rejected() -> None:
    assert is_safe_public_url("https://example.com") is True
    assert is_safe_public_url("file:///etc/passwd") is False
    assert is_safe_public_url("ftp://example.com/file.txt") is False
    assert is_safe_public_url("http://localhost:8787") is False
    assert is_safe_public_url("http://127.0.0.1:8787") is False
    assert is_safe_public_url("http://192.168.1.1") is False
    assert is_safe_public_url("http://metadata.google.internal") is False


def test_live_target_file_contains_no_bilibili_real_urls() -> None:
    targets = load_live_targets()
    urls = iter_target_urls(targets)
    assert urls
    assert all("bilibili.com" not in url.lower() for url in urls)
    assert all("b23.tv" not in url.lower() for url in urls)
    assert all(is_safe_public_url(url) for url in urls)
