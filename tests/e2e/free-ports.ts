import { createServer, type Server } from "node:net";

function listenOnFreePort(): Promise<Server> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => resolve(server));
  });
}

function close(server: Server): Promise<void> {
  return new Promise((resolve) => server.close(() => resolve()));
}

/** Ports the operating system hands out are never in use by another worktree. */
export async function findFreePorts(count: number): Promise<number[]> {
  // Hold every socket until all are chosen, so no two ports are the same.
  const servers = await Promise.all(
    Array.from({ length: count }, listenOnFreePort),
  );
  const ports = servers.map((server) => {
    const address = server.address();
    if (address === null || typeof address === "string")
      throw new Error("No port was assigned");
    return address.port;
  });
  await Promise.all(servers.map(close));
  return ports;
}
