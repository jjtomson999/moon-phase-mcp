// 動作確認:実際の MCP クライアントでローカルサーバーにつなぎ、全ツールを呼ぶ
// 使い方:別のターミナルで `npm run dev` を動かしてから `npm run test`
// (デプロイ後は MCP_URL=https://xxx.vercel.app/mcp npm run test で本番も確認できる)
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";

const url = new URL(process.env.MCP_URL ?? "http://localhost:3333/mcp");
// Claude と同じく、最新の 2026-07-28 版で server/discover から接続する
const client = new Client({ name: "test", version: "1.0.0" }, { versionNegotiation: { mode: "auto" } });
await client.connect(new StreamableHTTPClientTransport(url));

const { tools } = await client.listTools();
console.log("tools:", tools.map((t: { name: string }) => t.name).join(", "));

const show = async (name: string, args: Record<string, unknown>) => {
  const r = await client.callTool({ name, arguments: args });
  const text = (r.content as { type: string; text: string }[])[0].text;
  console.log(`\n--- ${name} ${JSON.stringify(args)}${r.isError ? " (error)" : ""}\n${text}`);
};

await show("get_moon_phase", { date: "2026-11-24T23:00" });
await show("get_next_moon_phases", { date: "2026-11-01", count: 4 });
await show("get_next_moon_phases", { date: "2026-11-01", type: "full", count: 2, timeZone: "UTC" });
await show("get_moon_calendar", { year: 2026, month: 12 });
await show("get_moon_phase", { date: "1800-01-01" });
await show("get_moon_phase", { timeZone: "Mars/Olympus" });

await client.close();

// 2025 年版のクライアント(initialize から始める)でも答えられるか:素の HTTP で確認
const legacy = await fetch(url, {
  method: "POST",
  headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
  body: JSON.stringify({
    jsonrpc: "2.0",
    id: 1,
    method: "initialize",
    params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "legacy-test", version: "1" } },
  }),
});
console.log("\n--- legacy initialize (2025-06-18):", legacy.status, (await legacy.text()).slice(0, 200));
