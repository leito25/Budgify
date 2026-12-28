import { readFile } from "node:fs/promises";
import { extname, isAbsolute, join, relative, sep } from "node:path";
import { isAppUrl } from "./links.js";

export interface RequestContext {
  /** The folder of the built web app. */
  distDir: string;
  /** The one address requests are forwarded to. */
  serviceOrigin: string;
  send: (url: string, init: RequestInit) => Promise<Response>;
}

const FORWARDED_HEADERS = ["authorization", "content-type"];

const CONTENT_TYPES: Record<string, string> = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".ttf": "font/ttf",
  ".txt": "text/plain; charset=utf-8",
};

function refused(status: number): Response {
  return new Response(null, { status });
}

function isForServer(path: string): boolean {
  return path === "/config.json" || path.startsWith("/api/");
}

/** The file inside `distDir` that a path names, or null if it names none. */
function bundledPath(distDir: string, path: string): string | null {
  let name: string;
  try {
    name = decodeURIComponent(path);
  } catch {
    return null;
  }
  if (name.includes("\\") || name.includes("\0")) return null;
  const file = join(distDir, name === "/" ? "index.html" : name);
  const inside = relative(distDir, file);
  const escapes = inside.split(sep)[0] === ".." || isAbsolute(inside);
  return escapes ? null : file;
}

async function bundledFile(distDir: string, path: string): Promise<Response> {
  const file = bundledPath(distDir, path);
  if (!file) return refused(403);
  try {
    const type = CONTENT_TYPES[extname(file)] ?? "application/octet-stream";
    return new Response(new Uint8Array(await readFile(file)), {
      headers: { "Content-Type": type },
    });
  } catch {
    return refused(404);
  }
}

async function forwardInit(request: Request): Promise<RequestInit> {
  const headers = new Headers();
  for (const name of FORWARDED_HEADERS) {
    const value = request.headers.get(name);
    if (value !== null) headers.set(name, value);
  }
  const body = await request.arrayBuffer();
  return {
    method: request.method,
    headers,
    body: body.byteLength > 0 ? body : undefined,
    redirect: "manual",
    credentials: "omit",
  };
}

function isRedirect(response: Response): boolean {
  const { status, type } = response;
  return type === "opaqueredirect" || (status >= 300 && status < 400);
}

/**
 * Answers the page with the service's status, type and body. A redirect could
 * take the token elsewhere, so it fails like a lost connection.
 */
async function forward(
  request: Request,
  url: URL,
  { serviceOrigin, send }: RequestContext,
): Promise<Response> {
  try {
    const target = `${serviceOrigin}${url.pathname}${url.search}`;
    const answer = await send(target, await forwardInit(request));
    if (isRedirect(answer)) return Response.error();
    const type = answer.headers.get("content-type");
    const body = await answer.arrayBuffer();
    return new Response(body.byteLength > 0 ? body : null, {
      status: answer.status,
      headers: type ? { "Content-Type": type } : {},
    });
  } catch {
    return Response.error();
  }
}

/** Every `app://` request: a bundled file, a forward to the service, or a refusal. */
export async function handleAppRequest(
  request: Request,
  context: RequestContext,
): Promise<Response> {
  const url = new URL(request.url);
  if (!isAppUrl(url)) return refused(403);
  if (isForServer(url.pathname)) return forward(request, url, context);
  if (request.method !== "GET" && request.method !== "HEAD")
    return refused(405);
  return bundledFile(context.distDir, url.pathname);
}
