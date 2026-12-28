// The .ts extension lets the Android build script import this file in plain Node.
import { isAndroidApp } from "./platform.ts";

/** The hosted service's address without a trailing slash. Throws unless it is HTTPS. */
export function serviceAddress(value: string | undefined): string {
  let url: URL;
  try {
    url = new URL(value ?? "");
  } catch {
    throw new Error("The service address is missing or not a web address.");
  }
  if (url.protocol !== "https:")
    throw new Error("The service address must start with https://.");
  if (url.username || url.password || url.search || url.hash)
    throw new Error("The service address must be a plain address.");
  return url.href.replace(/\/+$/, "");
}

/** Where to reach a service path: the same origin on the web, the hosted service in the app. */
export function servicePath(path: string): string {
  if (!isAndroidApp()) return path;
  return `${serviceAddress(import.meta.env.VITE_SERVICE_URL)}${path}`;
}
