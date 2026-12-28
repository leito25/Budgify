/**
 * The origin of the hosted service. It carries the session token, so only a
 * bare HTTPS address is accepted.
 */
export function parseServiceAddress(value: string | undefined): string {
  if (!value) throw new Error("The service address is missing.");
  const url = URL.canParse(value) ? new URL(value) : null;
  if (url?.protocol !== "https:")
    throw new Error("The service address must be an HTTPS address.");
  // Anything beyond the origin shows up in `href`, even an empty "?" or "#".
  if (url.href !== `${url.origin}/`)
    throw new Error(
      "The service address must be the origin only, without credentials, a path, a query or a fragment.",
    );
  return url.origin;
}
