/**
 * The public face of the identity entry: what a site imports. The value
 * lives in organization.mjs, where the typecheck can read it against the
 * declaration here; beside a .d.mts, TypeScript would skip it.
 */
export {
  CASOMO_ORGANIZATION,
  COMPANY_COLOPHON,
  COMPANY_LETTER_LINE,
  COMPANY_REGISTER,
  FACEBOOK_PAGE,
  ICO_REGISTER,
  LINKEDIN,
  REGISTERED_IN,
  REGISTERED_OFFICE,
} from "./organization.mjs";
export {CASOMO_UTM, tagged} from "./attribution.mjs";
