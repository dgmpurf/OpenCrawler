const INTERNAL_HOSTNAMES = new Set([
  'localhost',
  'local',
  'internal',
  'metadata.google.internal',
]);

function normalizeHostname(hostname) {
  return String(hostname || '')
    .trim()
    .toLowerCase()
    .replace(/^\[/, '')
    .replace(/\]$/, '')
    .replace(/\.$/, '');
}

function parseIpv4(hostname) {
  const parts = hostname.split('.');
  if (parts.length !== 4) {
    return null;
  }

  const numbers = [];
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) {
      return null;
    }
    const value = Number(part);
    if (!Number.isInteger(value) || value < 0 || value > 255) {
      return null;
    }
    numbers.push(value);
  }

  return numbers;
}

function isPrivateIpv4(parts) {
  const [a, b] = parts;
  return (
    a === 10 ||
    a === 127 ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 169 && b === 254)
  );
}

export function isPrivateOrLocalHostname(hostname) {
  const host = normalizeHostname(hostname);
  if (!host) {
    return true;
  }

  if (
    INTERNAL_HOSTNAMES.has(host) ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return true;
  }

  if (host === '::1' || host === '0:0:0:0:0:0:0:1') {
    return true;
  }

  const mappedIpv4 = host.startsWith('::ffff:') ? parseIpv4(host.slice('::ffff:'.length)) : null;
  if (mappedIpv4) {
    return isPrivateIpv4(mappedIpv4);
  }

  const ipv4 = parseIpv4(host);
  return ipv4 ? isPrivateIpv4(ipv4) : false;
}

export function normalizeAndValidateUrl(url) {
  const input = url instanceof URL ? url.href : String(url ?? '').trim();
  if (!input) {
    throw new Error('URL is required.');
  }

  let parsed;
  try {
    parsed = new URL(input);
  } catch {
    throw new Error(`Invalid URL: ${input}`);
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`Unsafe URL protocol "${parsed.protocol}". Only http: and https: are allowed.`);
  }

  if (isPrivateOrLocalHostname(parsed.hostname)) {
    throw new Error(`Unsafe URL hostname "${parsed.hostname}" is local, private, or internal.`);
  }

  parsed.hash = '';
  return parsed.toString();
}

export function assertSafeHttpUrl(url) {
  normalizeAndValidateUrl(url);
  return true;
}
