#!/usr/bin/env node
// The retention periods. The company's own periods have no outside source
// to check them against, so each is held only to being a whole, positive
// count; Tally's backup window and the periods that follow a published one
// are held to their sources, re-typed here so a slip in either copy fails.
// The hand-written declaration (index.d.mts) is held to the code, so a
// period declared and never exported fails the typecheck here.
import {strict as assert} from "node:assert";
import * as periods from "./periods.mjs";

/** @type {typeof import("./index.d.mts")} */
const declared = periods;

for (const [name, value] of Object.entries(declared)) {
  if (typeof value !== "number") continue;
  assert.ok(Number.isInteger(value) && value > 0, `${name} is a positive count`);
}

// The days tally.so/help/gdpr gives for its backups, read 6 Oct 2026.
const TALLY_STATED_BACKUP_DAYS = 90;
assert.equal(declared.TALLY_BACKUP_DAYS, TALLY_STATED_BACKUP_DAYS);
assert.equal(new URL(declared.TALLY_BACKUPS_URL).protocol, "https:");

// Six years after the financial year ends, as GOV.UK states it
// (read 28 Nov 2026):
// https://www.gov.uk/running-a-limited-company/company-and-accounting-records
assert.equal(declared.ACCOUNTING_RECORDS_YEARS, 6);
// Six years, the limitation period for a claim founded on tort or on
// contract, Limitation Act 1980, ss 2 and 5 (both read 28 Nov 2026):
// https://www.legislation.gov.uk/ukpga/1980/58/section/2
// https://www.legislation.gov.uk/ukpga/1980/58/section/5
assert.equal(declared.DATA_PROTECTION_RECORDS_YEARS, 6);
// Thirty days to acknowledge a complaint, Data Protection Act 2018,
// s 164A(3) (read 28 Nov 2026):
// https://www.legislation.gov.uk/ukpga/2018/12/section/164A
assert.equal(declared.COMPLAINT_ACKNOWLEDGE_DAYS, 30);

console.log("retention tests OK");
