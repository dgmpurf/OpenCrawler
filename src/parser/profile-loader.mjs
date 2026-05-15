import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

function resolveProjectPath(relativePath) {
  const currentFile = fileURLToPath(import.meta.url);
  return path.resolve(path.dirname(currentFile), '../..', relativePath);
}

const DEFAULT_PROFILE_PATH = resolveProjectPath('site_profiles/generic.json');

function isArrayOfStrings(value) {
  return Array.isArray(value) && value.every((entry) => typeof entry === 'string');
}

export function validateSiteProfile(profile) {
  if (!profile || typeof profile !== 'object') {
    throw new Error('Invalid profile: profile must be an object.');
  }
  if (typeof profile.site !== 'string' || !profile.site.trim()) {
    throw new Error('Invalid profile: "site" must be a non-empty string.');
  }
  if (!Number.isFinite(Number(profile.version))) {
    throw new Error('Invalid profile: "version" must be a number.');
  }
  if (!profile.article || typeof profile.article !== 'object') {
    throw new Error('Invalid profile: "article" section is required.');
  }

  const fields = Object.keys(profile.article);
  if (fields.length === 0) {
    throw new Error('Invalid profile: article must include at least one field.');
  }

  for (const [fieldName, fieldProfile] of Object.entries(profile.article)) {
    if (!fieldProfile || typeof fieldProfile !== 'object') {
      throw new Error(`Invalid profile: article field "${fieldName}" must be an object.`);
    }
    if (!isArrayOfStrings(fieldProfile.selectors) || fieldProfile.selectors.length === 0) {
      throw new Error(`Invalid profile: article field "${fieldName}" requires a non-empty selectors array.`);
    }
  }

  return profile;
}

export async function loadSiteProfile(profilePath) {
  const rawText = await readFile(profilePath, 'utf8');
  let profile;
  try {
    profile = JSON.parse(rawText);
  } catch {
    throw new Error(`Invalid profile JSON: failed to parse ${profilePath}`);
  }

  return validateSiteProfile(profile);
}

export async function loadDefaultProfile(profilePath = DEFAULT_PROFILE_PATH) {
  return loadSiteProfile(profilePath);
}
