/** Error helpers with no IO, for any module. */

/** An error's message, or the thrown value as text.  @param {unknown} err */
export const messageOf = (err) => (err instanceof Error ? err.message : String(err));
