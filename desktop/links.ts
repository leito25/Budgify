export const APP_SCHEME = "app";
const APP_HOST = "budgify";
export const APP_URL = `${APP_SCHEME}://${APP_HOST}/`;

export type LinkAction = "stay" | "browser" | "block";

export function isAppUrl(url: URL): boolean {
  return (
    url.protocol === `${APP_SCHEME}:` &&
    url.host === APP_HOST &&
    !url.username &&
    !url.password
  );
}

export function linkAction(address: string): LinkAction {
  if (!URL.canParse(address)) return "block";
  const url = new URL(address);
  if (isAppUrl(url)) return "stay";
  return url.protocol === "http:" || url.protocol === "https:"
    ? "browser"
    : "block";
}
