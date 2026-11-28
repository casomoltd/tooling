/**
 * The periods every Casomo site's privacy page states: how long Casomo keeps
 * what a reader sends and its records, and how soon it answers a complaint.
 * One company, so one set of periods, and a site that names one imports it
 * rather than keeping a copy that drifts. The contact and call-recording
 * periods are the company's own, from its record of processing activities;
 * the records periods follow a period that law or official guidance sets,
 * and the complaint period is set by statute, each cited; Tally's backup
 * window is Tally's, from its statement, and a processor's own retention
 * statement is linked where a page links it rather than restating it. A
 * period that only one site's forms have stays in that site.
 *
 * Its types are index.d.mts.
 */

/** The months Tally keeps a contact message before deleting it: each contact
 *  form's "Submissions data retention", set in Tally's editor (a push leaves
 *  it alone, as the form code sends no such setting). Tally counts it in
 *  months. */
export const TALLY_CONTACT_MESSAGE_MONTHS = 3;

/** The days after our last exchange with someone before our inbox copy of
 *  their message is due for deletion, at the next monthly review. Counted
 *  from the last exchange, so it resets while a conversation goes on. */
export const CONTACT_INBOX_DAYS = 90;

/** The months after our last exchange with someone before our record of the
 *  conversation is due for deletion, at the next monthly review. */
export const CONVERSATION_RECORDS_MONTHS = 12;

/** The days after a recorded call before its recording, transcript and notes
 *  are due for deletion, at the next monthly review: long enough to follow up
 *  the call and finish the work it was about. Its own period, not the
 *  conversation records', so the recording can go while the note of what was
 *  discussed stays. */
export const CALL_RECORDINGS_DAYS = 90;

/** Tally's own statement that deleted form data leaves its backups within
 *  `TALLY_BACKUP_DAYS` (read 6 Oct 2026). */
export const TALLY_BACKUPS_URL = "https://tally.so/help/gdpr";

/** Anthropic's own statement of how long it keeps an organisation's data,
 *  content its safety checks flag included (updated 1 Jul 2026, read 28 Nov
 *  2026): a privacy page links it rather than restating periods that are
 *  Anthropic's to change. */
export const ANTHROPIC_RETENTION_URL =
  "https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data";

/** The days Tally's backups keep deleted form data, as `TALLY_BACKUPS_URL`
 *  states: a fact about Tally's backups, not a promise of ours. */
export const TALLY_BACKUP_DAYS = 90;

/** The years a company keeps its accounting records after the end of the
 *  financial year they belong to, as GOV.UK states it
 *  (https://www.gov.uk/running-a-limited-company/company-and-accounting-records,
 *  read 28 Nov 2026). */
export const ACCOUNTING_RECORDS_YEARS = 6;

/** The years correspondence about a data protection request is kept after
 *  the request is closed: the six-year limitation period for a claim it
 *  could bear on, whether founded on tort (Limitation Act 1980, s 2,
 *  https://www.legislation.gov.uk/ukpga/1980/58/section/2) or on contract
 *  (s 5, https://www.legislation.gov.uk/ukpga/1980/58/section/5); both read
 *  28 Nov 2026. */
export const DATA_PROTECTION_RECORDS_YEARS = 6;

/** The days to acknowledge a data protection complaint: Data Protection Act
 *  2018, s 164A(3)
 *  (https://www.legislation.gov.uk/ukpga/2018/12/section/164A, in force
 *  from 19 June 2026, read 28 Nov 2026). */
export const COMPLAINT_ACKNOWLEDGE_DAYS = 30;
