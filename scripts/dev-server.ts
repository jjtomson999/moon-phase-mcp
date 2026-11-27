// ローカル確認用:Vercel と同じように JSON の本文を読んでから api/mcp.ts に渡す
import { createServer } from "node:http";
import handler from "../api/mcp.js";

const port = Number(process.env.PORT ?? 3333);

createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", "http://localhost");
  if (url.pathname !== "/mcp" && url.pathname !== "/api/mcp") {
    res.statusCode = 404;
    res.end("Not found");
    return;
  }
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  const raw = Buffer.concat(chunks).toString();
  (req as typeof req & { body?: unknown }).body = raw ? JSON.parse(raw) : undefined;
  await handler(req, res);
}).listen(port, () => console.log(`MCP server: http://localhost:${port}/mcp`));
