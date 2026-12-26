// Studio configuration. Both env vars must be present or the studio fails
// closed (any /{gate} path renders a plain 404).
export const STUDIO_PATH = (process.env.STUDIO_PATH ?? "")
  .trim()
  .replace(/^\/+|\/+$/g, "");
export const SESSION_SECRET = (process.env.SESSION_SECRET ?? "").trim();
/** Needed once, to create the first admin. Remove it from the environment afterwards. */
export const SETUP_CODE = (process.env.STUDIO_SETUP_CODE ?? "").trim();
export const SETUP_CODE_MIN = 16;

export const SESSION_COOKIE = "av_studio";
export const SESSION_DAYS = 30;

const PATH_RE = /^[a-z0-9]+(-[a-z0-9]+)+$/; // two-or-more words, hyphenated

export function studioConfigured(): boolean {
  return (
    STUDIO_PATH.length >= 6 &&
    STUDIO_PATH.length <= 64 &&
    PATH_RE.test(STUDIO_PATH) &&
    SESSION_SECRET.length >= 32
  );
}
