const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function hostnameFromUrl(url) {
  return new URL(url).hostname.toLowerCase();
}

export function createHostRateLimiter({ defaultDelayMs = 0, now = () => Date.now(), sleep = defaultSleep } = {}) {
  const lastSeenByHost = new Map();
  const delayMs = Math.max(0, Number(defaultDelayMs) || 0);

  return {
    async waitForHost(url) {
      const host = hostnameFromUrl(url);
      const lastSeenAt = lastSeenByHost.get(host);
      if (!Number.isFinite(lastSeenAt)) {
        return;
      }

      const waitMs = Math.max(0, lastSeenAt + delayMs - now());
      if (waitMs > 0) {
        await sleep(waitMs);
      }
    },

    updateHost(url) {
      const host = hostnameFromUrl(url);
      lastSeenByHost.set(host, now());
    },
  };
}
