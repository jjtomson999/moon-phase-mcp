# Moon Phase MCP Server (月の満ち欠け)

An MCP server that tells AI assistants about the Moon's phases: the phase at any moment, the exact times of upcoming new and full moons, and a monthly moon calendar.

It uses the same calculation as the [Moon Phase Simulator (月の満ち欠けシミュレーター)](https://moon-phase-jjtomson999s-projects.vercel.app/) web app: new and full moon times from Meeus, *Astronomical Algorithms* (chapter 49), accurate to within a few minutes.

- **Endpoint:** `https://<your-deployment>.vercel.app/mcp` (Streamable HTTP, stateless; MCP 2026-07-28 and 2025-era clients)
- **Authentication:** none
- **Cost:** free
- **Data:** read-only calculations; nothing is stored

## Tools

All tools are read-only. Times are returned as ISO 8601 in the requested time zone (`local`) and in UTC (`utc`). The default time zone is `Asia/Tokyo`. Supported dates: 1900–2100.

### `get_moon_phase`

The Moon's phase at a given moment.

| Argument | Type | Required | Description |
|---|---|---|---|
| `date` | string | no | `YYYY-MM-DD` or `YYYY-MM-DDTHH:mm`. Read in `timeZone` unless it ends with `Z` or an offset. Defaults to now. |
| `timeZone` | string | no | IANA time zone, e.g. `Asia/Tokyo`, `UTC`, `America/New_York`. |

Returns: `phaseName` (Japanese, e.g. 満月), `phaseNameEn` (e.g. Full Moon), `moonAgeDays`, `illuminationPercent`, `waxing`, `phaseAngleDegrees`.

### `get_next_moon_phases`

The next new moons and/or full moons after a given moment.

| Argument | Type | Required | Description |
|---|---|---|---|
| `date` | string | no | Start point. Defaults to now. |
| `count` | integer | no | 1–24, default 4. |
| `type` | `"all"` \| `"new"` \| `"full"` | no | Default `all`. |
| `timeZone` | string | no | IANA time zone. |

### `get_moon_calendar`

One month of moon data: phase, age and illumination for each day (at 12:00 local time), plus the exact new and full moon times in that month.

| Argument | Type | Required | Description |
|---|---|---|---|
| `year` | integer | yes | 1900–2100 |
| `month` | integer | yes | 1–12 |
| `timeZone` | string | no | IANA time zone. |

## Example

> "When is the next full moon in Tokyo?"

`get_next_moon_phases({ "type": "full", "count": 1 })` →

```json
{ "type": "full", "nameJa": "満月", "time": { "local": "2026-12-24T10:28+09:00", "utc": "2026-12-24T01:28:35Z" } }
```

## Accuracy and limits

- New and full moon times: within a few minutes (Meeus, main correction terms only).
- Moon age and illumination between new and full moon are interpolated, so they are approximate (good for everyday and classroom use, not for precise astronomy).
- Moonrise/moonset and the Moon's position in the sky are not provided.

## Run locally

```bash
npm install
npm run dev     # http://localhost:3333/mcp
npm run test    # in another terminal: calls every tool
```

Check a deployment: `MCP_URL=https://<your-deployment>.vercel.app/mcp npm run test`

## Deploy to Vercel

1. Push this folder to a new GitHub repository.
2. In Vercel: **Add New → Project**, import the repository, leave Framework Preset as **Other**, and deploy.
3. In **Settings → Deployment Protection**, turn **Vercel Authentication** off so the endpoint is public.
4. Your endpoint is `https://<project>.vercel.app/mcp`.

## Support

Open an issue on this repository.
