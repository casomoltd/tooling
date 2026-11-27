---
name: check-legal-pages
description: >-
  The rubric for a site's legal pages: its terms, any consumer contract
  it sells under, its privacy notice and the order-flow wording that carries
  them. UK consumer contract law, UK GDPR and PECR, read at source, with a
  yes-or-no test per rule and the house rules on top. Reach for it when a terms
  page, privacy notice, cookie list, contract or the wording on a form that
  collects personal data or takes an order is written or changed, on
  any site. Not for prose voice line by line (a copy reviewer) or visual
  design (`page-design`). Not legal advice: the
  points marked inference go to a solicitor. Preloaded by the
  `legal-pages-review` agent.
user-invocable: false
---

# Check legal pages

## Intent

Govern whether a site's legal pages say everything UK law requires of the business behind them, say it plainly, and match what the site and its services actually do. This is a compliance checklist, not legal advice: a rule marked **inference** is a reading for a solicitor to confirm.

## Applies-to

A site's terms, any consumer contract it sells under, its privacy notice and browser-storage list, and the form, email and invoice wording that collects personal data or forms a contract. Preloaded by the [`legal-pages-review`](../../agents/legal-pages-review.md) agent, which runs the review.

The idea underneath every rule: **a legal page is a description of our own practice.** Each sentence states what we do, what we send to whom, how long we keep it and what the reader can do about it. A page that is complete but wrong about the site is a worse failure than one that is short.

## Owns-vs-defers

This owns what the legal pages must contain, where each item must appear, and whether each claim matches the code and the services the site uses. It defers:

- prose voice line by line, to a copy standard and its reviewer (H3 here covers only the legal register);
- visual design and page build, to [`page-design`](../page-design/SKILL.md) and a page-design reviewer;
- whether a figure is right, to whatever owns the figure, which the binding names;
- a provider's own practice (how it stores, secures, retains, transfers or trains on data), to that provider's terms (H5).

## Reading the rules

Each site states how the rules apply to it in its [binding](#bindings); a rule's test that names the binding reads it there. "We" and "our" in a rule mean the business behind the site.

**Page kinds** the "Met in" column uses: **Terms** (the site's terms page), **Contract** (a consumer contract the site sells under, with the sections of the terms page it relies on), **Privacy** (the privacy notice, including its storage list), **Flow** (the wording on forms, emails and invoices that collect data or form a contract), **Practice** (something we do that no page can satisfy).

**Which rules win.** C, D and H are requirements. S is structure and form: where an S rule cannot be met without dropping something C, D or H requires, the requirement wins and the miss is recorded.

## C: consumer contract rules

**Applies when** the site sells to consumers at a distance. C23 applies to every site, whoever it sells to; C28 and C29 to every site run by a registered company, which the binding confirms.

| Id | Rule | Source | Met in | Test |
|---|---|---|---|---|
| C1 | Before the consumer is bound, give or make available the Schedule 2 information, clearly. "Made available" means they can reasonably be expected to know how to reach it. | CCR [reg 13(1)(a)](https://www.legislation.gov.uk/uksi/2013/3134/regulation/13), reg 8, [Sch 2](https://www.legislation.gov.uk/uksi/2013/3134/schedule/2) | Contract, Flow | Is the contract linked before the order step and carried by the confirming email, and does it hold every applicable Schedule 2 item? |
| C2 | Give or make available the model cancellation form before the consumer is bound. | CCR reg 13(1)(b), [Sch 3 Part B](https://www.legislation.gov.uk/uksi/2013/3134/schedule/3) | Contract | Is the form in the contract, following the model? |
| C3 | Directly before the order is placed, show the main characteristics and the total price including tax, clearly and prominently. | CCR [reg 14(1)-(2)](https://www.legislation.gov.uk/uksi/2013/3134/regulation/14) | Flow | Are what is sold and its total price beside the control that places the order, which the binding names? |
| C4 | The consumer must explicitly acknowledge that the order means an obligation to pay, and the button must say so ("order with obligation to pay" or an unambiguous equivalent). Otherwise they are not bound. | CCR reg 14(3)-(5) | Flow | Is the paying button labelled as a payment, and does no earlier step imply an obligation the terms say does not yet exist? |
| C5 | Say which means of payment are accepted, at the latest at the start of ordering. | CCR reg 14(6) | Flow, Contract | Does the first step of ordering say how payment is made, and do the terms name the methods? |
| C6 | Confirm the contract on a durable medium, with all Schedule 2 information, before performance starts. Email or an attachment counts; a link to a web page that can change does not. | CCR [reg 16](https://www.legislation.gov.uk/uksi/2013/3134/regulation/16), reg 5 "durable medium"; BIS guidance Dec 2013; Case C-49/11 | Flow, Contract | Is there a confirmation on a durable medium after the contract is made and before work starts, carrying the Schedule 2 information unless an earlier durable copy already did? |
| C7 | We carry the burden of proving we gave the information. | CCR reg 17 | Practice | Do we keep the order (any request tick, its time), the emails sent and the version of the terms sent? |
| C8 | 14 days to cancel without a reason, ending 14 days after the day the contract is made. | CCR [regs 29-30](https://www.legislation.gov.uk/uksi/2013/3134/regulation/30) | Contract | Do the terms state 14 days and the day they run from? |
| C9 | Any clear statement cancels. We cannot require a form or a channel. Sending it before the period ends is in time. | CCR [reg 32](https://www.legislation.gov.uk/uksi/2013/3134/regulation/32) | Contract | Do the terms accept any clear statement and say the form is optional? |
| C10 | No performance inside the 14 days without the consumer's express request. A tick they make themselves counts; a pre-ticked box or a clause in the terms does not. | CCR [reg 36(1)](https://www.legislation.gov.uk/uksi/2013/3134/regulation/36) | Flow | Is the start request a box the consumer ticks, not pre-ticked, and if ordering is impossible without it, does the binding record that reading? |
| C11 | The right to cancel is lost on full performance only if performance began at the consumer's request and with their acknowledgement that the right would be lost. | CCR reg 36(2) | Flow, Contract | Does the tick carry the acknowledgement, and do the terms state when the right ends? |
| C12 | If what is sold is digital content, or the binding relies on reg 37 for an early start, the confirmation must repeat the consent and the acknowledgement. | CCR reg 16(3), [reg 37](https://www.legislation.gov.uk/uksi/2013/3134/regulation/37) | Flow | Does the confirmation restate the request to start and the acknowledgement? |
| C13 | If the cancellation information is not given, the period extends by up to 12 months and the consumer bears no cost for work done. | CCR [reg 31](https://www.legislation.gov.uk/uksi/2013/3134/regulation/31), reg 36(6) | Contract | Consequence of failing C1, C2 or C8; no separate test. |
| C14 | After a cancellation, refund everything within 14 days of being told, by the same means of payment, with no fee. | CCR [reg 34](https://www.legislation.gov.uk/uksi/2013/3134/regulation/34) | Contract | Do the terms state 14 days, the same means and no fee? |
| C15 | A consumer who cancels after asking for an early start pays in proportion to the work done, unless we say otherwise. A more favourable promise binds us. | CCR reg 36(4), Sch 2(n); CRA s 50 | Contract | Do the terms say plainly what a cancellation after an early start costs? |
| C16 | A service must be performed with reasonable care and skill. | CRA [s 49](https://www.legislation.gov.uk/ukpga/2015/15/section/49) | Contract | Do the terms state the standard, and does nothing contradict it? |
| C17 | What we say or write about the service, and the Schedule 2 information, are terms of the contract; a change is not effective unless expressly agreed. | CRA [s 50](https://www.legislation.gov.uk/ukpga/2015/15/section/50) | Contract, Terms | Do the terms fix the version that applies to an order and reserve no right to change it afterwards? Do the price, delivery time and any promise match everywhere they appear? |
| C18 | Remedies for a service that falls short: repeat performance at our cost, then a price reduction, refunded within 14 days by the same means, with no fee. | CRA [ss 54-56](https://www.legislation.gov.uk/ukpga/2015/15/section/56) | Contract | Do the terms offer correction free of charge, and a reduction or refund? |
| C19 | Liability for lack of reasonable care and skill cannot be excluded, nor limited below the price paid, and any limit is subject to the fairness test. | CRA [s 57](https://www.legislation.gov.uk/ukpga/2015/15/section/57) | Contract, Terms | Does any sentence exclude liability for carelessness, or cap it below the price? |
| C20 | A term is unfair if it causes a significant imbalance to the consumer's detriment. Grey list: limiting rights on poor performance, binding to terms not seen before the contract, changing terms or the service unilaterally, hindering legal action. | CRA [s 62](https://www.legislation.gov.uk/ukpga/2015/15/section/62), [Sch 2 Part 1](https://www.legislation.gov.uk/ukpga/2015/15/schedule/2) | Contract, Terms | Check each liability, suspension, change and courts clause against the grey list. |
| C21 | Written terms must be transparent: plain, intelligible, legible. An unclear term is read in the consumer's favour. | CRA [ss 64, 68, 69](https://www.legislation.gov.uk/ukpga/2015/15/section/68) | All | Could a consumer say what each paragraph commits each side to? |
| C22 | A consumer may sue where they live, and can only be sued there. An exclusive English-courts clause does not bind a consumer in Scotland or Northern Ireland. | Civil Jurisdiction and Judgments Act 1982 [s 15B](https://www.legislation.gov.uk/ukpga/1982/27/section/15B); CRA s 74 | Contract, Terms | Is the courts clause non-exclusive for a consumer outside England and Wales? |
| C23 | The website shows, easily and permanently: name, geographic address, email, register and number, VAT number if registered. Prices say whether they include tax. | ECR [reg 6](https://www.legislation.gov.uk/uksi/2002/2013/regulation/6) | Terms or Privacy | Are all of those on a page every visitor can reach? Is each price stated with its tax position? |
| C24 | Before the order: the steps to conclude the contract, whether we file it and whether it stays accessible, how to correct input errors, and the language. Terms must be storable and reproducible. | ECR [reg 9](https://www.legislation.gov.uk/uksi/2002/2013/regulation/9) | Contract, Flow | Are the steps listed with the one that forms the contract, and filing, correction and language covered? |
| C25 | Acknowledge the order electronically without undue delay, and give a way to correct errors before it is placed. | ECR [reg 11](https://www.legislation.gov.uk/uksi/2002/2013/regulation/11) | Flow | Is there an acknowledging email, and can the consumer review their input before sending? |
| C26 | Make available: a postal or email address, a telephone number, the official address, legal form, the general terms, the law and courts clause, any guarantee not imposed by law, the price and the main features. | PSR [regs 7-8](https://www.legislation.gov.uk/uksi/2009/2999/regulation/8), reg 11 | Terms, Contract | Is the legal form stated? A telephone number is required by reg 7(2)(b) unless the service falls under an exclusion in reg 2(2); the binding records any such reading (**inference**). |
| C27 | Respond to complaints as quickly as possible and make best efforts to resolve them. | PSR [reg 12](https://www.legislation.gov.uk/uksi/2009/2999/regulation/12); CCR Sch 2(k) | Contract, Terms | Do the terms say how to complain and what we do with one? |
| C28 | The registered name appears on the website, order forms, invoices, receipts and business letters (**inference** that a transactional email is one). | SI 2015/17 [reg 24](https://www.legislation.gov.uk/uksi/2015/17/regulation/24) | Flow, all | Is the company name on each? |
| C29 | The website, order forms and business letters also carry the part of the UK of registration, the registered number and the registered office. | SI 2015/17 [reg 25](https://www.legislation.gov.uk/uksi/2015/17/regulation/25) | Flow, Terms or Privacy | Do they carry all three? **Inference** that a web form is an order form and an email a business letter. |
| C30 | A page that describes what is sold with its price is an invitation to purchase: it must give the total price, who the trader is, the business address and email, and the existence of a right to cancel. | DMCC [s 230](https://www.legislation.gov.uk/ukpga/2024/13/section/230) | Flow, Practice | Wherever a price is shown, are the trader, address, email and the cancel right on it or linked from it? |
| C31 | Do not present a right the law gives as a distinctive feature of our offer. | DMCC [Sch 20 para 11](https://www.legislation.gov.uk/ukpga/2024/13/schedule/20) | Contract, Flow | Is each statutory right labelled as a legal right, kept apart from our own promises? |
| C32 | Reviews: none fake, incentives disclosed, not published misleadingly, with reasonable steps taken to keep it so. | DMCC Sch 20 para 13; CMA208 | Practice | Is there a written rule for publishing a review, and evidence behind each quote? |

### Schedule 2 items

Each applicable item must be in the contract (C1, C6). Letters are the Schedule's own: (a) main characteristics; (b) identity of the trader; (c) geographic address and email; (f) total price including taxes; (j) payment, performance and delivery time; (k) complaint handling; (l) conditions, time limit and procedure for cancelling; (n) cost of cancelling after an early start; (o) when the right to cancel is lost; (q) after-sales promises; (v), (w) functionality and compatibility, for digital content. The rest ((d), (e), (g), (h), (i), (m), (p), (r) to (u), (x)) apply only if the offer has that feature; the binding says which are not applicable.

## D: data protection rules

**Applies to** every site that collects personal data or stores anything on a visitor's device.

| Id | Rule | Source | Met in | Test |
|---|---|---|---|---|
| D1 | Give the Article 13 information at the time of collection, actively: a short notice and a prominent link at the form itself. A page on the website alone is not enough. | Art 13(1); ICO "When should we provide privacy information?" | Flow, Privacy | Does each form that collects personal data, whether or not it forms a contract, carry a short notice and a link before the first personal question on the route, however the form is delivered (embedded, over several screens, or as a separate upload step)? |
| D2 | State the right to complain to us, and handle one: acknowledge within 30 days, respond without undue delay, tell the person the outcome. Not a precondition of going to the regulator. | Art 13(2)(ca); DPA s 164A | Privacy, Practice | Does the notice say how to complain to us and what happens next? |
| D3 | State the right to complain to the regulator, the Information Commission, with contact details. | Art 13(2)(d) | Privacy | Is the regulator named with a link? |
| D4 | Concise, transparent, intelligible, plain language. Bring forward any use that may be unexpected. | Art 12(1); ICO "How should we draft" | Privacy | Is every unexpected use (an upload, an AI tool, recording) in the top layer? |
| D5 | State each purpose with its lawful basis, and name each legitimate interest relied on. | Art 13(1)(c)-(d); ICO legitimate interests | Privacy | One line per purpose with its basis, and every legitimate interest named? Is the same kind of record given the same basis everywhere? |
| D6 | The right to object is brought to attention explicitly and separately from other information. | Art 21(4) | Privacy | Does it have its own heading or paragraph? |
| D7 | Record a legitimate interests assessment for each such purpose. | ICO legitimate interests (a "should"); Art 5(2) | Practice | Is there a written assessment for each? |
| D8 | Name the recipients, processors included, specifically. No vague "partners". | Art 13(1)(e) | Privacy | Is every service named with what it receives from us? |
| D9 | State each transfer outside the UK and what covers it: adequacy regulations, or the safeguard and how to get a copy. | Art 13(1)(f) as amended | Privacy | Are the destinations named, with the kind of cover (adequacy regulations, an approved transfer mechanism, contract terms) and how to get a copy? Each provider's own mechanism stays in its terms (H5). |
| D10 | State the retention period per category, or the criteria. Keep nothing longer than necessary. | Art 13(2)(a); Art 5(1)(e) | Privacy | Does every category have a period, and does it match what the systems do? Periods are ours: what we keep and the deletion we set. A provider's own backups and logs stay in its terms (H5). |
| D11 | Analytics without consent is lawful only inside the statistical-purposes exception: sole purpose is statistics on how the service is used, to improve it; aggregated; not for identifying or tracking people; clear information; a simple, free way to object. | PECR Sch A1 para 5; ICO storage guidance, "What are the exceptions?" | Privacy, Practice | Is there an opt-out the visitor can use on the site itself, without writing to us, and is the analytics set up as aggregate statistics? |
| D12 | Consent is needed for "logs or recordings of individual visitors to your website and the actions they took". Masking inputs does not change that (**inference**). Where consent is needed for the storage, consent is also the lawful basis. | ICO storage guidance, "Using web analytics tools to monitor or track people" | Privacy, Practice | Is session recording off, or on only after an opt-in? |
| D13 | Disclose everything stored on the device: what, why, who sets it, how long. This applies even to storage that needs no consent. | PECR reg 6; ICO storage guidance | Privacy | Does the storage list name every cookie and key the site sets, its own and its third parties', with purpose, party, duration and each storage kind used (cookie, local, session), checked against the code? |
| D14 | Collect only what the purpose needs. | Art 5(1)(c); ICO data minimisation | Privacy, Flow, Practice | Does each form ask only for what its purpose needs, and say what not to send? |
| D15 | Special category data (health, trade union membership and the rest) needs an Article 9 condition, and the notice must name the category. | Art 9; ICO special category data | Privacy, Flow | Where such data could arrive, do the notice and the form say we don't want it and what we do if it arrives? |
| D16 | Say whether giving the data is a requirement of a contract and what follows from not giving it. | Art 13(2)(e) | Privacy | Does the notice say which answers are needed and which are optional? |
| D17 | Marketing email needs consent, which must be as easy to withdraw as to give. | PECR reg 22; Art 13(2)(c) | Privacy | Does the notice state consent, the unsubscribe route and any confirmation step? |
| D18 | A feedback request is not direct marketing only while it is genuine research with nothing promotional in it. | ICO "Identify direct marketing" | Privacy, Practice | Does any feedback email carry no offer, referral ask or newsletter prompt? |
| D19 | A new use needs the notice updated first, and the change brought to people's attention before the processing starts. | Art 13(3); ICO "Should we test, review and update" | Practice | Is every live use disclosed in the live notice? |
| D20 | Keep a dated record of past notices. | ICO audit framework, Transparency toolkit (an expectation) | Privacy, Practice | Is the page dated, and does a versioned record, which the binding names, hold each past version? |
| D21 | Using an AI tool is disclosed: the provider as a recipient, the transfer, the purpose. Where a person checks the output, no solely automated significant decision is made and Article 13(2)(f) is not triggered; where none does, it applies. | Art 13(1)(e)-(f); Arts 22A-22D; ICO automated decision-making | Privacy, Practice | Does the notice say what the tool is used for, who provides it and that a person checks the result, or, where none does, does it give the Art 13(2)(f) information? |
| D22 | Identifiers taken from the page address (advert tags, click ids) and kept with a person's record are personal data: disclose the purpose and basis. Reading them from the address needs no consent; holding them in a cookie or browser storage would. | Art 13(1)(c); ICO storage guidance on link decoration | Privacy | Where the site keeps such identifiers with a record, is that disclosed, and are they kept off the device by every script the site loads, its own and third parties'? |
| D23 | A layered notice is permitted. The top layer says who we are, what we collect and why, and warns early of anything unexpected. Every Article 13 item is reachable by a clear link. | ICO "What methods can we use" | Privacy | Does the top of the page meet that, and does every Article 13 item appear on the page? |
| D24 | Name the controller with contact details, and state the person's rights: access, rectification, erasure, restriction, portability, and withdrawing consent where consent is the basis. | Art 13(1)(a), 13(2)(b)-(c) | Privacy | Are the controller and its contact details stated, and is each right listed with how to use it? |

**Article 13 items** are each placed by a rule above: D2 to D6, D8 to D10, D16, D17, D21 and D24 between them cover the list, and D23 makes each reachable.

## H: house rules

**Applies to** every site. Each has no external source.

| Id | Rule | Met in | Test |
|---|---|---|---|
| H1 | Where the site gives figures, a section on relying on them states their assumptions and limits, and limits liability only "to the extent the law allows", with the statutory carve-out: a limitation, not a blanket exclusion. | Terms, Contract | Present, with the carve-out? |
| H2 | Where the site gives figures, that section is stated once per document, under one heading, not beside every button. | Terms, Contract | Stated once, under one heading? |
| H3 | Legal sections lead with the commitment and put the limit after it. The rest of the voice is the copy standard's. | All | Read the liability and privacy promises aloud as a hostile reader would. |
| H4 | A point belongs once per document; other sections link to it. | All | Is each boundary stated once? |
| H5 | Third parties are named, with what each receives from us and a link to its terms. Nothing from their own legal documents is restated: how they store, secure, retain, back up, transfer or train on data is theirs to say. | Privacy, Contract | Does any sentence describe a provider's own practice rather than what we send it? |
| H6 | No change log on a legal page: each shows only the date it was last updated, and that date identifies a contract's version. The versioned record holds every past version (D20). | Terms, Contract, Privacy | Is there a dated line and no change log? |

## S: structure and form

**Applies to** every site, weighed below C, D and H.

| Id | Rule | Weight | Met in | Test |
|---|---|---|---|---|
| S1 | **Scope.** The page says at once whether it governs browsing or buying, and where the other is. | Guidance (CMA37; GOV.UK) | Terms, Contract | Does the first paragraph say which it is and link the other? |
| S2 | **Upfront price.** Wherever what is sold and a price appear together, the all-in price is clear. | Guidance (CMA209) | Contract, Flow | Price with its tax position and "nothing else to pay" at each place? |
| S3 | **Deliverable.** What they receive, what is outside scope, and what starts the delivery clock. | Guidance | Contract | All three findable from the headings? |
| S4 | **Cancellation apart from remedies.** Change-of-mind cancellation is kept apart from what happens if the service is late, wrong or not as described. | Guidance | Contract | Separate subheadings? |
| S5 | **Prominence.** Important, unusual or onerous terms are visible at the decision, not only behind a link. A summary cannot cure an unfair clause. | Guidance (CMA37); CRA [s 62](https://www.legislation.gov.uk/ukpga/2015/15/section/62) | Contract, Flow | Is each important, unusual or onerous term (the loss of the cancel right is the standing example) visible at the order step and in any summary, not only behind a link? |
| S6 | **Consistency.** The advert, the form, the terms and the invoice make the same promises in the same words. | Guidance (CMA37; CMA209) | All | One phrasing per promise? |
| S7 | **Saveable record.** The consumer gets a copy they can keep, and we can say which version applied. The web page stays the primary reading format; a PDF is a fixed copy. | Guidance | Contract, Flow | Attached, versioned, and readable as a page? |
| S8 | **Changes.** An effective date near the title, and revisions that apply to future orders only. | Guidance (CMA37) | Contract, Terms | Present, with no right to rewrite an order already made? |
| S9 | **Contract on a phone.** A phone user can jump to price, cancellation and complaints, each under its own heading in the contract or a page it relies on. | Guidance (GOV.UK accessibility) | Contract | Each under its own heading? |
| S10 | **Opening layer.** The top layer D23 asks for links to rights, complaints and tracking choices. | Guidance (ICO) | Privacy | Those links present? |
| S11 | **Local against sent.** It is clear which inputs stay on the device and which leave it, checked against the live site. | Guidance | Privacy, Practice | Stated, and true of the code? |
| S12 | **Organised by activity,** not by lawful basis, with purpose, basis and retention under each activity. | Guidance for the mapping, editorial for the layout | Privacy | Can each activity be read alone? |
| S13 | **AI surfaced early.** Any AI use (D21) appears in the opening layer and at the form. | Guidance (ICO) | Privacy, Flow | In the opening layer and the form's notice? |
| S14 | **Tracking choices.** The storage list (D13) and any controls (D11, D12) are reachable from one cookies section. | Guidance (ICO) | Privacy | A cookies section with the list and any switch? |
| S15 | **Rights and complaints** (D2, D3, D6) each have their own subheading. | Guidance (ICO) | Privacy | Three subheadings? |
| S16 | **Privacy on a phone.** A phone user can find form sharing, tracking settings and the complaints route without a wide table. | Guidance (ICO; GOV.UK accessibility) | Privacy | Labelled lines or lists, not wide tables? |
| S17 | **Headings** are descriptive and front-loaded. | Guidance (GOV.UK; CMA37) | All | Could a reader predict the answer from the heading? |
| S18 | **Sentences** are short, one idea to a paragraph, as the copy standard sets. A legal term stays where plain wording would change its meaning. | Editorial | All | Longest sentences read aloud. |
| S19 | **Answer first.** The first sentence under a heading answers it. | Guidance (NN/g) | All | Read only the first sentence under each heading. |
| S20 | **Build.** One H1, nested headings, a short linked contents list, costs, conditions and complaint routes never collapsed, WCAG 2.2 AA, and selectable text in any downloadable copy. | Guidance (GOV.UK; WCAG) | All | Checked on the built page. |

## Sources

- **C:** read at source on legislation.gov.uk, 26 Nov 2026: [CCR](https://www.legislation.gov.uk/uksi/2013/3134), [CRA](https://www.legislation.gov.uk/ukpga/2015/15), [ECR](https://www.legislation.gov.uk/uksi/2002/2013), [PSR](https://www.legislation.gov.uk/uksi/2009/2999), [SI 2015/17](https://www.legislation.gov.uk/uksi/2015/17), [DMCC](https://www.legislation.gov.uk/ukpga/2024/13).
- **D:** read at source, 26 and 27 Nov 2026: UK GDPR as amended by the Data (Use and Access) Act 2025 ([Article 13](https://www.legislation.gov.uk/eur/2016/679/article/13)), DPA 2018 [s 164A](https://www.legislation.gov.uk/ukpga/2018/12/section/164A), [Articles 22A to 22D](https://www.legislation.gov.uk/eur/2016/679/article/22A), [PECR](https://www.legislation.gov.uk/uksi/2003/2426) with [Schedule A1](https://www.legislation.gov.uk/uksi/2003/2426/schedule/A1), and the ICO's guidance on [the right to be informed](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/individual-rights/the-right-to-be-informed/), [storage and access technologies](https://ico.org.uk/for-organisations/direct-marketing-and-privacy-and-electronic-communications/guidance-on-the-use-of-storage-and-access-technologies/) (29 April 2026) [complaints](https://ico.org.uk/for-organisations/how-to-deal-with-data-protection-complaints/) (8 May 2026) and [automated decision-making](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/individual-rights/automated-decision-making-and-profiling/) (draft, 31 March 2026).
- **H:** house rules, with no external source.
- **S:** guidance from CMA37, CMA209, GOV.UK, the ICO and Nielsen Norman Group, not verified at source: "guidance" where it rests on a regulator, "editorial" where the point is house style.
- **Inference:** a reading of the source that no guidance confirms.

## Bindings

Each site binds this rubric in its own repo, in `docs/legal-bindings.md`, by rule id and never by copy: which pages exist and where, which families and rules apply, which Schedule 2 items do not, the trader's legal form, what owns any figure the site gives, the versioned record that keeps past pages (D20, H6), what the site's owner has settled so it is not raised again, and any rules of the site's own. A rule the binding does not mention applies as written.
