// Vercel の関数:/mcp(と /api/mcp)で MCP を受ける。
// MCP SDK v2 の createMcpHandler を使い、最新の 2026-07-28 版(server/discover など)と
// 2025 年版(initialize から始まる接続)の両方に、状態を持たない形で答える。
import { createMcpHandler } from "@modelcontextprotocol/server";
import { createServer } from "../src/mcp-server.js";

const mcp = createMcpHandler(() => createServer(), {
  responseMode: "json",
  onerror: (err) => console.error("[mcp]", err.message),
});

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Accept, Mcp-Session-Id, Mcp-Protocol-Version, Mcp-Method, Mcp-Name, Authorization",
  "Access-Control-Expose-Headers": "Mcp-Session-Id",
};

async function handle(request: Request): Promise<Response> {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });

  const started = Date.now();
  const response = await mcp.fetch(request);
  for (const [k, v] of Object.entries(CORS)) response.headers.set(k, v);

  // 調査用:どんなリクエストが来て、何を返したかを1行ログに残す
  console.log(
    JSON.stringify({
      method: request.method,
      url: new URL(request.url).pathname,
      status: response.status,
      ms: Date.now() - started,
      protocolVersion: request.headers.get("mcp-protocol-version"),
      ua: request.headers.get("user-agent"),
    }),
  );
  return response;
}

export const GET = handle;
export const POST = handle;
export const DELETE = handle;
export const OPTIONS = handle;
