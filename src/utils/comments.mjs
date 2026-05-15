export function dedupeComments(comments) {
  if (!Array.isArray(comments)) {
    return comments;
  }

  const seen = new Set();
  const output = [];

  for (let i = 0; i < comments.length; i += 1) {
    const c = comments[i];
    if (!c || typeof c !== 'object') {
      output.push(c);
      continue;
    }

    const key =
      c.id !== undefined
        ? `id:${String(c.id)}`
        : c.cid !== undefined
          ? `cid:${String(c.cid)}`
          : c.comment_id !== undefined
            ? `comment_id:${String(c.comment_id)}`
            : `${c.user || ''}|${c.createdAt || c.time || ''}|${String(c.text || '').slice(0, 120)}`;

    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    output.push(c);
  }

  return output;
}

