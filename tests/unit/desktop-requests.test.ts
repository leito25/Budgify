import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { handleAppRequest, type RequestContext } from "../../desktop/requests";

const serviceOrigin = "https://service.budgify.ng";
let root: string;
let distDir: string;

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), "budgify-requests-"));
  distDir = join(root, "dist");
  await mkdir(join(distDir, "assets"), { recursive: true });
  await writeFile(join(distDir, "index.html"), "<title>Budgify</title>");
  await writeFile(join(distDir, "assets", "index.js"), "export {};");
  await writeFile(join(distDir, "assets", "font.ttf"), "font");
  await writeFile(join(root, "secret.txt"), "outside");
});

afterAll(() => rm(root, { recursive: true, force: true }));

function setup(answer: () => Promise<Response> = async () => new Response()) {
  const send = vi.fn<RequestContext["send"]>(() => answer());
  const ask = (url: string, init?: RequestInit) =>
    handleAppRequest(new Request(url, init), {
      distDir,
      serviceOrigin,
      send,
    });
  return { send, ask };
}

describe("bundled files", () => {
  it.each([
    ["app://budgify/", "text/html; charset=utf-8", "<title>Budgify</title>"],
    [
      "app://budgify/assets/index.js",
      "text/javascript; charset=utf-8",
      "export {};",
    ],
    ["app://budgify/assets/font.ttf", "font/ttf", "font"],
  ])("serves %s with its type", async (url, type, content) => {
    const { ask, send } = setup();
    const response = await ask(url);
    expect(response.headers.get("content-type")).toBe(type);
    expect(await response.text()).toBe(content);
    expect(send).not.toHaveBeenCalled();
  });

  it.each([
    "app://budgify/..%2fsecret.txt",
    "app://budgify/assets/..%2f..%2fsecret.txt",
    "app://budgify/..%5csecret.txt",
    "app://budgify/%00",
    "app://budgify/%E0%A4%A",
  ])("refuses %s", async (url) => {
    expect((await setup().ask(url)).status).toBe(403);
  });

  it.each(["app://budgify/../secret.txt", "app://budgify/%2e%2e/secret.txt"])(
    "never leaves the folder for %s",
    async (url) => {
      expect((await setup().ask(url)).status).toBe(404);
    },
  );

  it("answers 404 for a missing file and 405 for a write", async () => {
    const { ask } = setup();
    expect((await ask("app://budgify/missing.js")).status).toBe(404);
    expect(
      (await ask("app://budgify/index.html", { method: "POST" })).status,
    ).toBe(405);
  });
});

describe("forwarding", () => {
  it.each([
    ["app://budgify/config.json", "/config.json"],
    ["app://budgify/api/search?q=a%20b", "/api/search?q=a%20b"],
  ])("sends %s to the service", async (url, path) => {
    const { ask, send } = setup();
    await ask(url);
    expect(send.mock.calls[0][0]).toBe(`${serviceOrigin}${path}`);
  });

  it.each([
    "app://budgify/health",
    "app://budgify/api",
    "app://budgify/apix/loans",
    "app://budgify/api/../health",
  ])("does not forward %s", async (url) => {
    const { ask, send } = setup();
    await ask(url);
    expect(send).not.toHaveBeenCalled();
  });

  it.each(["app://elsewhere/api/loans", "https://budgify.ng/api/loans"])(
    "refuses another host (%s)",
    async (url) => {
      const { ask, send } = setup();
      expect((await ask(url)).status).toBe(403);
      expect(send).not.toHaveBeenCalled();
    },
  );

  it("keeps the method, body, token and type, and nothing else", async () => {
    const { ask, send } = setup();
    await ask("app://budgify/api/loans", {
      method: "POST",
      headers: {
        Authorization: "Bearer token",
        "Content-Type": "application/json",
        Origin: "app://budgify",
        Cookie: "a=1",
      },
      body: '{"name":"Laptop"}',
    });
    const init = send.mock.calls[0][1];
    expect(init.method).toBe("POST");
    expect([...new Headers(init.headers)]).toEqual([
      ["authorization", "Bearer token"],
      ["content-type", "application/json"],
    ]);
    expect(new TextDecoder().decode(init.body as ArrayBuffer)).toBe(
      '{"name":"Laptop"}',
    );
    expect(init.redirect).toBe("manual");
    expect(init.credentials).toBe("omit");
  });

  it("forwards the Personal routes with the token", async () => {
    const { ask, send } = setup();

    await ask("app://budgify/api/personal/search?q=a", {
      headers: { Authorization: "Bearer token" },
    });

    const [url, init] = send.mock.calls[0];
    expect(url).toBe(`${serviceOrigin}/api/personal/search?q=a`);
    expect(new Headers(init.headers).get("authorization")).toBe("Bearer token");
  });

  it("passes back the status, type and body", async () => {
    const { ask } = setup(async () =>
      Response.json(
        { detail: "No" },
        { status: 409, headers: { "Set-Cookie": "a=1" } },
      ),
    );
    const response = await ask("app://budgify/api/loans");
    expect(response.status).toBe(409);
    expect([...response.headers]).toEqual([
      ["content-type", "application/json"],
    ]);
    expect(await response.json()).toEqual({ detail: "No" });
  });

  it("passes back an answer without a body", async () => {
    const { ask } = setup(async () => new Response(null, { status: 204 }));
    const response = await ask("app://budgify/api/loans/x", {
      method: "DELETE",
    });
    expect(response.status).toBe(204);
  });

  it("does not follow a redirect", async () => {
    const { ask, send } = setup(async () =>
      Response.redirect("https://elsewhere.ng/api/loans", 307),
    );
    expect((await ask("app://budgify/api/loans")).type).toBe("error");
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("makes a failed forward a network error", async () => {
    const { ask } = setup(() => Promise.reject(new TypeError("offline")));
    expect((await ask("app://budgify/config.json")).type).toBe("error");
  });
});
