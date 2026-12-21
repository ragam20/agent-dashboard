import type { IncomingMessage } from "node:http";

export function singleHeader(req: IncomingMessage, name: string) {
  const values = req.headersDistinct[name];
  if (!values) return undefined;
  return values.length === 1 ? values[0] : null;
}

export function hasLocalOrigin(req: IncomingMessage, bindHost: string) {
  const port = req.socket.localPort;
  if (!port) return false;
  const host = singleHeader(req, "host")?.toLowerCase();
  const origin = singleHeader(req, "origin");
  return [bindHost, "localhost"].some((name) => {
    const authority = `${name}:${port}`;
    return (
      (host === authority || (port === 80 && host === name)) &&
      (origin === undefined || origin === `http://${port === 80 ? name : authority}`)
    );
  });
}
