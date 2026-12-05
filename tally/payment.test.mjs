#!/usr/bin/env node
// Tests for the payment block: the shape the translator writes, the forms it
// refuses, and the Stripe connection a push carries across. A push that sent
// the block without the live `stateUuid` would be accepted and quietly leave
// the form unable to take a payment, so that is pinned here.
import {strict as assert} from "node:assert";

import {stableUuid} from "./address.mjs";
import {codeVersion, droppedAnswers, formChanges, liveVersion} from "./compare.mjs";
import {keepConnections, withoutConnection} from "./payment.mjs";
import {toBlocks, toSettings} from "./translator.mjs";
import {BLOCK_TYPES} from "./vocabulary.mjs";

/** @import {FormDefinition, Page} from "./index.d.mts" */

/** @type {Page} */
const ask = {key: "ask", items: [{kind: "text", key: "nickname", title: "Nickname",
  required: false}]};
/** @type {Page} */
const pay = {key: "pay", items: [{kind: "payment", key: "fee", amount: 100,
  currency: "GBP"}]};

/** @param {Page[]} pages @returns {FormDefinition} */
const formOf = (pages) => ({
  key: "pay-form", title: "Pay", pageButton: "Continue",
  locale: {currencyFormat: "POUND", currencySymbol: "£", dateFormat: "dd/MM/yyyy"},
  pages,
  settings: {hasProgressBar: false, saveForLater: false, hasPartialSubmissions: false,
    pageAutoJump: false, badges: false},
});

const form = formOf([ask, pay]);
const blocks = toBlocks(form);
const paymentUuid = stableUuid(form.key, "fee/payment");
const payment = blocks.find((b) => b.uuid === paymentUuid);

// The block as Tally stores it, written unconnected: required, in the
// currency's smallest unit, in a PAYMENT group of its own.
assert.deepEqual(payment && {type: payment.type, groupType: payment.groupType,
  groupUuid: payment.groupUuid, payload: payment.payload}, {
  type: BLOCK_TYPES.Payment, groupType: BLOCK_TYPES.Payment,
  groupUuid: stableUuid(form.key, "fee/payment/group"),
  payload: {isRequired: true, isConfigured: false, currency: "GBP", amount: 100},
});

// Submit takes the payment, so one payment, on the last page, of a whole
// positive number of pence.
assert.throws(() => toBlocks(formOf([pay, ask])), /goes on the last page/);
assert.throws(() => toBlocks(formOf([ask, {...pay, items: [...pay.items,
  {kind: "payment", key: "tip", amount: 50, currency: "GBP"}]}])), /one payment/);
for (const amount of [0, -100, 1.5]) {
  assert.throws(() => toBlocks(formOf([ask, {...pay, items: [{kind: "payment",
    key: "fee", amount, currency: "GBP"}]}])), /smallest unit/);
}

// A push takes the connection from the live block with the same uuid, and
// leaves every other block as the code wrote it.
const connected = {isRequired: true, isConfigured: true, currency: "GBP",
  amount: 100, stateUuid: "state-1"};
const live = blocks.map((b) => (b.uuid === paymentUuid
  ? {...b, payload: connected} : b));
const sent = keepConnections(blocks, live);
assert.deepEqual(sent.find((b) => b.uuid === paymentUuid)?.payload, connected);
assert.deepEqual(sent.filter((b) => b.uuid !== paymentUuid),
  blocks.filter((b) => b.uuid !== paymentUuid));

// A changed price still goes out, with the connection kept.
const repriced = toBlocks(formOf([ask, {...pay, items: [{kind: "payment",
  key: "fee", amount: 4900, currency: "GBP"}]}]));
assert.deepEqual(keepConnections(repriced, live)
  .find((b) => b.uuid === paymentUuid)?.payload, {...connected, amount: 4900});

// A form not yet connected, or not yet holding the block, is sent as written.
assert.deepEqual(keepConnections(blocks, blocks), blocks);
assert.deepEqual(keepConnections(blocks, []), blocks);

// The connection isn't the code's, so connecting by hand is no edit for
// tally diff to report and no difference for a push to flag.
const code = codeVersion(blocks, toSettings(form));
const liveForm = {id: "abc", name: "Pay", status: "PUBLISHED", blocks: live,
  settings: code.settings};
assert.deepEqual(formChanges(code, liveVersion(liveForm, code), (u) => u), []);
const livePayment = live.find((b) => b.uuid === paymentUuid);
assert.ok(livePayment);
assert.deepEqual(withoutConnection(livePayment).payload,
  {isRequired: true, currency: "GBP", amount: 100});

// A payment holds answers, so a push that drops it is refused like a question.
assert.deepEqual(droppedAnswers(liveForm, toBlocks(formOf([ask]))),
  [`  payment (${paymentUuid})`]);

console.log("tally payment tests OK");
