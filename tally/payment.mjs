/**
 * The payment block's rules its shape can't carry: where a form may take one,
 * and its Stripe connection. They stay together because both exist for the one
 * block Tally charges through, and the translator holds no room for more.
 * The connection is made by hand in Tally's editor and held in two payload
 * fields no definition can know: `stateUuid`, which Tally makes on
 * connecting, and `isConfigured`. Tally takes a push that leaves
 * `stateUuid` out and drops the connection (docs/tally.md § Payment), so a
 * push copies both from the live block, and a comparison leaves them out,
 * since neither is the code's to set.
 */
import {BLOCK_TYPES} from "./vocabulary.mjs";

/** @import {Page, Payment} from "./index.d.mts" */

/** A block as the code writes it or the API returns it: the type is only a
 *  string in Tally's reply.
 *  @typedef {{uuid: string, type: string, payload: Record<string, unknown>}}
 *    AnyBlock */

/** The fields a payment block's Stripe connection lives in. */
const CONNECTION_FIELDS = Object.freeze(["isConfigured", "stateUuid"]);

/**
 * Refuse a payment the form can't take: Submit takes the payment, so there is
 * one and it sits on the last page; Tally stores the amount in whole minor
 * units, so a fraction or an amount of nought or less can't be charged.
 * @param {Page[]} pages
 */
export function checkPayments(pages) {
  const last = pages.length - 1;
  const payments = pages.flatMap((page, index) => page.items
    .filter((i) => i.kind === "payment")
    .map((item) => ({item: /** @type {Payment} */ (item), index})));
  if (payments.length > 1) throw new Error("A form takes one payment");
  for (const {item, index} of payments) {
    if (index !== last) {
      throw new Error(`${item.key}: a payment goes on the last page, whose `
        + "Submit takes it");
    }
    if (!Number.isInteger(item.amount) || item.amount <= 0) {
      throw new Error(`${item.key}: amount ${item.amount} is not a whole `
        + "number of the currency's smallest unit above nought");
    }
  }
}

/**
 * The blocks to send, each payment block given the connection its live
 * block holds. One the live form doesn't hold, or holds unconnected, goes as
 * the code wrote it.
 * @template {AnyBlock} B
 * @param {B[]} blocks
 * @param {AnyBlock[]} live
 * @returns {B[]}
 */
export function keepConnections(blocks, live) {
  const held = new Map(live
    .filter((b) => b.type === BLOCK_TYPES.Payment)
    .map((b) => [b.uuid, b.payload]));
  return blocks.map((block) => {
    const payload = held.get(block.uuid);
    if (block.type !== BLOCK_TYPES.Payment || payload === undefined) return block;
    const connection = Object.fromEntries(CONNECTION_FIELDS
      .filter((field) => field in payload)
      .map((field) => [field, payload[field]]));
    return {...block, payload: {...block.payload, ...connection}};
  });
}

/**
 * A block as a comparison reads it: a payment block without its connection.
 * @template {Omit<AnyBlock, "uuid">} B
 * @param {B} block
 * @returns {B}
 */
export function withoutConnection(block) {
  if (block.type !== BLOCK_TYPES.Payment) return block;
  const payload = Object.fromEntries(Object.entries(block.payload)
    .filter(([field]) => !CONNECTION_FIELDS.includes(field)));
  return {...block, payload};
}
