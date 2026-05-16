export function createInMemoryQueue() {
  const entries = [];
  const index = new Map();

  function normalizeId(jobId) {
    return String(jobId || '');
  }

  function enqueue(job) {
    if (!job || !job.jobId) {
      return false;
    }
    const jobId = normalizeId(job.jobId);
    if (!jobId || index.has(jobId)) {
      return false;
    }
    entries.push(job);
    index.set(jobId, job);
    return true;
  }

  function dequeue() {
    const next = entries.shift();
    if (!next) {
      return null;
    }
    index.delete(String(next.jobId));
    return next;
  }

  function remove(jobId) {
    const id = normalizeId(jobId);
    if (!index.has(id)) {
      return false;
    }
    const job = index.get(id);
    const indexOfJob = entries.indexOf(job);
    if (indexOfJob >= 0) {
      entries.splice(indexOfJob, 1);
    }
    index.delete(id);
    return true;
  }

  function size() {
    return entries.length;
  }

  function list() {
    return [...entries];
  }

  return {
    enqueue,
    dequeue,
    remove,
    size,
    list,
  };
}
