/** False for a request another site made: a browser always says where a write came from. */
export function sameOrigin(headers: Headers): boolean {
  try {
    return new URL(headers.get("origin") ?? "").host === headers.get("host");
  } catch {
    return false; // missing, "null" or malformed
  }
}

const own = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;
/**
 * Lode has no sign-in, so it answers only under its own address. Otherwise a web page could point its
 * own domain name at this computer and read the courses (DNS rebinding). SITE_URL adds one address.
 */
export function knownHost(host: string | null): boolean {
  if (!host) return false;
  return own.test(host) || (URL.canParse(process.env.SITE_URL ?? "") && new URL(process.env.SITE_URL!).host === host);
}
