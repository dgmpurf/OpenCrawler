import { normalizeAndValidateUrl } from './security.mjs';

function cleanLine(line) {
  return String(line || '').replace(/#.*$/, '').trim();
}

function normalizeAgent(agent) {
  return String(agent || '').trim().toLowerCase();
}

function escapeRegex(value) {
  return value.replace(/[|\\{}()[\]^$+?.*]/g, '\\$&');
}

function pathMatches(path, pattern) {
  if (!pattern) {
    return false;
  }

  const regex = new RegExp(`^${escapeRegex(pattern).replace(/\\\*/g, '.*')}`);
  return regex.test(path);
}

export function getRobotsUrl(siteUrl) {
  const normalized = normalizeAndValidateUrl(siteUrl);
  const parsed = new URL(normalized);
  parsed.pathname = '/robots.txt';
  parsed.search = '';
  parsed.hash = '';
  return parsed.toString();
}

export function parseRobotsTxt(text) {
  const groups = [];
  let currentGroup = null;
  let seenRule = false;

  for (const rawLine of String(text || '').split(/\r?\n/)) {
    const line = cleanLine(rawLine);
    if (!line) {
      if (currentGroup && seenRule) {
        currentGroup = null;
        seenRule = false;
      }
      continue;
    }

    const separator = line.indexOf(':');
    if (separator === -1) {
      continue;
    }

    const key = line.slice(0, separator).trim().toLowerCase();
    const value = line.slice(separator + 1).trim();

    if (key === 'user-agent') {
      if (!currentGroup || seenRule) {
        currentGroup = { userAgents: [], rules: [] };
        groups.push(currentGroup);
        seenRule = false;
      }
      currentGroup.userAgents.push(normalizeAgent(value));
      continue;
    }

    if ((key === 'allow' || key === 'disallow') && currentGroup) {
      currentGroup.rules.push({
        type: key,
        path: value,
      });
      seenRule = true;
    }
  }

  return groups;
}

export function isAllowedByRobots(url, userAgent, rules) {
  const parsed = new URL(normalizeAndValidateUrl(url));
  const targetPath = `${parsed.pathname || '/'}${parsed.search || ''}`;
  const agent = normalizeAgent(userAgent || '*');
  const groups = Array.isArray(rules) ? rules : [];
  const matchingGroups = groups.filter((group) =>
    (group.userAgents || []).some((item) => item === '*' || agent.includes(item) || item.includes(agent)),
  );

  if (matchingGroups.length === 0) {
    return true;
  }

  let winner = null;
  for (const group of matchingGroups) {
    for (const rule of group.rules || []) {
      if (!rule.path) {
        continue;
      }
      if (!pathMatches(targetPath, rule.path)) {
        continue;
      }

      if (
        !winner ||
        rule.path.length > winner.path.length ||
        (rule.path.length === winner.path.length && rule.type === 'allow')
      ) {
        winner = rule;
      }
    }
  }

  return winner ? winner.type !== 'disallow' : true;
}
