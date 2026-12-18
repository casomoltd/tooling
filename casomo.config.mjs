// Every gate this repo configures, one key each. `privateRefs` gives the
// repo's visibility, which picks the leak scan's rules; the scan's own
// allowances are in gitleaks.allow.toml.
const config = {
  privateRefs: {
    // Stated, never looked up: CI has no login to ask GitHub with.
    visibility: 'public',
  },
};

export default config;
