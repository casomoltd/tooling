/**
 * Run an async step over a list with at most `limit` in flight, the results
 * in the list's order. A served build answers a few at a time without
 * starving, and a page that hangs holds up one worker, not the whole run.
 */

/**
 * @template T, R
 * @param {readonly T[]} items
 * @param {number} limit
 * @param {(item: T) => Promise<R>} step
 * @returns {Promise<R[]>}
 */
export const mapPooled = async (items, limit, step) => {
  if (!Number.isInteger(limit) || limit < 1) {
    throw new Error(`mapPooled needs a whole limit of 1 or more, not ${limit}`);
  }
  /** @type {R[]} */
  const results = new Array(items.length);
  let next = 0;
  const worker = async () => {
    for (let i = next++; i < items.length; i = next++) {
      results[i] = await step(items[i]);
    }
  };
  await Promise.all(Array.from({length: Math.min(limit, items.length)}, worker));
  return results;
};
