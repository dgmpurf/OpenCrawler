const DEFAULT_OPTIONS = {
  contentLengthDropRatio: 0.45,
  paragraphDropRatio: 0.6,
  missingFieldLimit: 2,
  importantSelectorPenalty: 0.24,
};

function toNumber(value, fallback = 0) {
  return Number.isFinite(Number(value)) ? Number(value) : fallback;
}

function dedupeReasons(reasons) {
  return [...new Set(reasons.filter((reason) => typeof reason === 'string' && reason.trim()))];
}

export function buildPageSignature(articleResult) {
  const extraction = articleResult?.extraction || {};
  const title = typeof articleResult?.title === 'string' ? articleResult.title : '';
  const content = typeof articleResult?.text === 'string' ? articleResult.text : '';

  const contentLength = toNumber(extraction.contentLength, content.trim().length);
  const paragraphCount = toNumber(extraction.paragraphCount, 0);

  return {
    profileSite: extraction.profileSite || 'generic',
    profileVersion: Number.isFinite(toNumber(extraction.profileVersion, 1))
      ? toNumber(extraction.profileVersion, 1)
      : 1,
    titleLength: title.trim().length,
    contentLength,
    paragraphCount,
    matchedSelectors: { ...(extraction.matchedSelectors || {}) },
    missingFields: Array.from(new Set(Array.isArray(extraction.missingFields) ? extraction.missingFields : [])),
  };
}

export function comparePageSignature(current, baseline) {
  const currentSignature = buildPageSignature(current);
  const baselineSignature = baseline ? buildPageSignature(baseline) : null;

  if (!baselineSignature) {
    return {
      currentSignature,
      baselineSignature: null,
      deltas: {},
    };
  }

  const contentBaseline = baselineSignature.contentLength || 0;
  const paragraphBaseline = baselineSignature.paragraphCount || 0;
  const titleLengthBaseline = baselineSignature.titleLength || 0;

  const contentLengthDelta = currentSignature.contentLength - contentBaseline;
  const paragraphCountDelta = currentSignature.paragraphCount - paragraphBaseline;

  return {
    currentSignature,
    baselineSignature,
    deltas: {
      contentLengthDelta,
      contentLengthRatio: contentBaseline ? currentSignature.contentLength / contentBaseline : 1,
      paragraphCountDelta,
      paragraphCountRatio: paragraphBaseline ? currentSignature.paragraphCount / paragraphBaseline : 1,
      titleLengthDelta: currentSignature.titleLength - titleLengthBaseline,
      titleLengthRatio: titleLengthBaseline ? currentSignature.titleLength / titleLengthBaseline : 1,
      missingFieldDelta:
        currentSignature.missingFields.length - baselineSignature.missingFields.length,
    },
    missingSelectors: {
      current: currentSignature.missingFields,
      baseline: baselineSignature.missingFields,
    },
  };
}

export function detectTemplateChange(articleResult, baselineSignature, options = {}) {
  const normalized = {
    ...DEFAULT_OPTIONS,
    ...options,
  };
  const currentSignature = buildPageSignature(articleResult);
  const comparison = comparePageSignature(articleResult, baselineSignature);
  const reasons = [];
  let confidence = 0;
  let changed = false;
  let severity = 'low';

  const base = comparison.baselineSignature || {};
  const deltas = comparison.deltas || {};

  if (currentSignature.titleLength === 0) {
    reasons.push('title missing');
    changed = true;
    confidence += 0.45;
    severity = 'high';
  }

  if (currentSignature.contentLength === 0) {
    reasons.push('content missing');
    changed = true;
    confidence += 0.35;
    severity = 'high';
  }

  if (deltas.contentLengthRatio != null && deltas.contentLengthRatio !== 0) {
    if (deltas.contentLengthRatio > 0 && deltas.contentLengthRatio < normalized.contentLengthDropRatio) {
      reasons.push('content length changed too much');
      changed = true;
      confidence += 0.2;
    }
    if (currentSignature.contentLength < normalized.contentLengthDropRatio * 80) {
      reasons.push('content too short');
      changed = true;
      confidence += 0.12;
    }
  } else if (currentSignature.contentLength < 30) {
    reasons.push('content too short');
    changed = true;
    confidence += 0.1;
  }

  if (deltas.paragraphCountRatio != null && deltas.paragraphCountRatio !== 0) {
    if (deltas.paragraphCountRatio > 0 && deltas.paragraphCountRatio < normalized.paragraphDropRatio) {
      reasons.push('paragraph count changed too much');
      changed = true;
      confidence += 0.18;
    }
  }

  if (currentSignature.missingFields.length >= normalized.missingFieldLimit) {
    reasons.push('too many missing fields');
    changed = true;
    confidence += 0.2;
  }

  const importantFields = ['title', 'content', 'author', 'publishedAt'];
  if (base.matchedSelectors) {
    for (const field of importantFields) {
      const baselineSelector = base.matchedSelectors[field];
      const currentSelector = currentSignature.matchedSelectors[field];
      if (baselineSelector && !currentSelector) {
        reasons.push(`selector miss for ${field}`);
        changed = true;
        confidence += normalized.importantSelectorPenalty;
      }
    }
  }

  if (confidence >= 0.8 || reasons.includes('title missing') && reasons.includes('content missing')) {
    severity = 'high';
  } else if (reasons.length >= 3 || confidence >= 0.55) {
    severity = 'medium';
  }

  if (!changed) {
    confidence = Math.max(0, confidence);
    severity = 'low';
  }

  return {
    changed,
    confidence: Number(Math.min(1, Math.max(0, confidence)).toFixed(2)),
    reasons: dedupeReasons(reasons),
    severity,
    currentSignature,
  };
}
