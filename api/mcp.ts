// Vercel の関数:/mcp(と /api/mcp)で MCP の Streamable HTTP を受ける。
// 状態を持たない(stateless)モードなので、リクエストごとにサーバーを作って捨てる。
import type { IncomingMessage, ServerResponse } from "node:http";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { createServer } from "../src/mcp-server.js";

type Req = IncomingMessage & { body?: unknown };

export default async function handler(req: Req, res: ServerResponse) {
  // 調査用:どんなリクエストが来て、何を返したかをログに残す
  const started = Date.now();
  res.on("finish", () => {
    console.log(
      JSON.stringify({
        method: req.method,
        url: req.url,
        status: res.statusCode,
        ms: Date.now() - started,
        accept: req.headers["accept"],
        contentType: req.headers["content-type"],
        protocolVersion: req.headers["mcp-protocol-version"],
        auth: req.headers["authorization"] ? "present" : "none",
        ua: req.headers["user-agent"],
        rpc: (req.body as { method?: string } | undefined)?.method,
      }),
    );
  });

  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Accept, Mcp-Session-Id, Mcp-Protocol-Version, Authorization");
  res.setHeader("Access-Control-Expose-Headers", "Mcp-Session-Id");

  if (req.method === "OPTIONS") {
    res.statusCode = 204;
    res.end();
    return;
  }

  // stateless なので GET(サーバーからの通知用ストリーム)と DELETE は使わない
  if (req.method !== "POST") {
    res.statusCode = 405;
    res.setHeader("Allow", "POST, OPTIONS");
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ jsonrpc: "2.0", error: { code: -32000, message: "Method not allowed." }, id: null }));
    return;
  }

  const server = createServer();
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  res.on("close", () => {
    transport.close();
    server.close();
  });

  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (err) {
    console.error(err);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ jsonrpc: "2.0", error: { code: -32603, message: "Internal server error" }, id: null }));
    }
  }
}
