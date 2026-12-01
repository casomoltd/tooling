import type {UtmTags} from "../attribution/index.d.mts";

/** Casomo Ltd as a schema.org `Organization`, for a page's JSON-LD.
 *
 *  Every field is read-only because the value is frozen: spread it into an
 *  untyped object literal, or type a JSON-LD field that holds it as
 *  `readonly string[]`, never as `string[]`. */
export interface CasomoOrganization {
  readonly "@type": "Organization";
  readonly "@id": string;
  readonly name: string;
  readonly url: `https://${string}`;
  readonly logo: string;
  /** The year of incorporation, as ISO 8601 `YYYY`, which schema.org's
   *  `Date` takes. */
  readonly foundingDate: `${number}`;
  /** The company's own profiles; a brand site's are on its own
   *  `Organization`. */
  readonly sameAs: readonly string[];
}

export declare const CASOMO_ORGANIZATION: CasomoOrganization;

/** An entry on a public register: its number, and the page that shows it. */
export interface Registration {
  readonly number: string;
  readonly url: `https://${string}`;
}

/** The company's Companies House record. */
export declare const COMPANY_REGISTER: Registration;
/** The company's registration with the ICO, as a data controller. */
export declare const ICO_REGISTER: Registration;
/** The company's registered office, as Companies House holds it. */
export declare const REGISTERED_OFFICE: string;

/** The part of the UK the company is registered in. */
export declare const REGISTERED_IN: string;

/** The company's details a business letter carries, in one sentence: name,
 *  where registered, number and registered office. */
export declare const COMPANY_LETTER_LINE: string;

/** One line of a colophon: its text, then either the register that proves
 *  it, by number, or the `source` where it is published. */
export type ColophonLine =
  | {readonly text: string; readonly register: Registration}
  | {readonly text: string; readonly source: string};

/** The colophon lines about the company every site carries: its
 *  registration, its ICO registration and its registered office. */
export declare const COMPANY_COLOPHON: readonly ColophonLine[];

/** The values Casomo's tagged links carry: a link is tagged only where the
 *  referrer goes missing, as from an email or an advert. */
export declare const CASOMO_UTM: {
  readonly sources: readonly ["casomo", "signature", "blog", "reddit", "facebook"];
  readonly media: readonly ["email", "footer", "paid"];
  readonly content: readonly ["showcase", "profile", "casomoltd"];
  /** A paid advert, numbered as it is made: `ad-1`, `ad-2`. */
  readonly campaigns: RegExp;
};

/** A link to a Casomo page with its tags added: `utmTagger` bound to
 *  {@link CASOMO_UTM}. Throws on a value the lists don't hold. */
export declare const tagged: (url: string, tags: UtmTags<
  (typeof CASOMO_UTM)["sources"][number],
  (typeof CASOMO_UTM)["media"][number],
  (typeof CASOMO_UTM)["content"][number]
> & {campaign?: `ad-${number}`}) => string;

/** The company's LinkedIn pages, by the `utm_content` value a link to each
 *  carries: every content value but a person's profile, which stays with
 *  the site. A content value with no page here fails the typecheck. */
export type CasomoLinkedIn = Readonly<Record<
  Exclude<(typeof CASOMO_UTM)["content"][number], "profile">, string
>>;

export declare const LINKEDIN: CasomoLinkedIn;

/** casomo.co.uk's Facebook Page, which the brand's own `Organization` names
 *  in its `sameAs`. */
export declare const FACEBOOK_PAGE: string;
