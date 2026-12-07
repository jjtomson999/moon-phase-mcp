// ローカル確認用:Node の http サーバーで受けて、Vercel と同じく Web 標準の Request にして api/mcp.ts に渡す
import { createServer } from "node:http";
import { Readable } from "node:stream";
import * as api from "../api/mcp.js";

const port = Number(process.env.PORT ?? 3333);
const handlers: Record<string, (r: Request) => Promise<Response>> = {
  GET: api.GET,
  POST: api.POST,
  DELETE: api.DELETE,
  OPTIONS: api.OPTIONS,
};

createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", `http://localhost:${port}`);
  const handler = handlers[req.method ?? ""];
  if ((url.pathname !== "/mcp" && url.pathname !== "/api/mcp") || !handler) {
    res.statusCode = 404;
    res.end("Not found");
    return;
  }
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  const body = chunks.length ? Buffer.concat(chunks) : undefined;
  const request = new Request(url, {
    method: req.method,
    headers: req.headers as Record<string, string>,
    body: req.method === "GET" || req.method === "HEAD" ? undefined : body,
  });
  const response = await handler(request);
  res.writeHead(response.status, Object.fromEntries(response.headers));
  if (response.body) Readable.fromWeb(response.body as never).pipe(res);
  else res.end();
}).listen(port, () => console.log(`MCP server: http://localhost:${port}/mcp`));
