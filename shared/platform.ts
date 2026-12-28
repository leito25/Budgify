/** The desktop app is the page served from its own `app:` address. */
export function isDesktopApp(): boolean {
  return window.location.protocol === "app:";
}
