// MCP サーバー本体:ツールの定義
import { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import {
  MAX_YEAR,
  MIN_YEAR,
  checkRange,
  checkTimeZone,
  monthCalendar,
  moonPhaseAt,
  parseLocalDateTime,
  upcomingPhases,
} from "./moon.js";

const DEFAULT_TZ = "Asia/Tokyo";

const timeZoneArg = z
  .string()
  .optional()
  .describe('IANA time zone used to read the input and format the output, e.g. "Asia/Tokyo" (default), "UTC", "America/New_York".');

const dateArg = z
  .string()
  .optional()
  .describe(
    'Date or date-time, e.g. "2026-12-24" or "2026-12-24T21:00". Read in the given time zone unless it ends with Z or an offset. Defaults to now.',
  );

const readOnly = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };

function resolveDate(date: string | undefined, timeZone: string): Date {
  return checkRange(date ? parseLocalDateTime(date, timeZone) : new Date());
}

function ok(data: unknown) {
  return { content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] };
}

function fail(err: unknown) {
  return { isError: true, content: [{ type: "text" as const, text: err instanceof Error ? err.message : String(err) }] };
}

export function createServer(): McpServer {
  const server = new McpServer(
    { name: "moon-phase", title: "月の満ち欠け (Moon Phase)", version: "1.0.0" },
    {
      instructions:
        "Moon phase calculator. Times are computed with Meeus' algorithm (new/full moon accurate to a few minutes). " +
        "Phase names are returned in Japanese (phaseName) and English (phaseNameEn). Default time zone is Asia/Tokyo.",
    },
  );

  server.registerTool(
    "get_moon_phase",
    {
      title: "Get moon phase",
      description:
        "Get the Moon's phase at a given date/time: phase name (Japanese and English), moon age in days, illuminated percentage, and whether it is waxing.",
      inputSchema: z.object({ date: dateArg, timeZone: timeZoneArg }),
      annotations: readOnly,
    },
    async ({ date, timeZone }) => {
      try {
        const tz = checkTimeZone(timeZone ?? DEFAULT_TZ);
        return ok(moonPhaseAt(resolveDate(date, tz), tz));
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "get_next_moon_phases",
    {
      title: "Get upcoming new and full moons",
      description: "List the next new moons and/or full moons after a given date/time, with exact times.",
      inputSchema: z.object({
        date: dateArg,
        count: z.number().int().min(1).max(24).optional().describe("How many events to return (1-24, default 4)."),
        type: z
          .enum(["all", "new", "full"])
          .optional()
          .describe('"full" for full moons only, "new" for new moons only, "all" for both (default).'),
        timeZone: timeZoneArg,
      }),
      annotations: readOnly,
    },
    async ({ date, count, type, timeZone }) => {
      try {
        const tz = checkTimeZone(timeZone ?? DEFAULT_TZ);
        const from = resolveDate(date, tz);
        const only = type === "new" || type === "full" ? type : undefined;
        return ok({ from: moonPhaseAt(from, tz).time, timeZone: tz, events: upcomingPhases(from, count ?? 4, tz, only) });
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "get_moon_calendar",
    {
      title: "Get monthly moon calendar",
      description:
        "Get a calendar of the Moon for one month: the phase, moon age and illumination for each day (at 12:00 local time), plus the exact times of new and full moons in that month.",
      inputSchema: z.object({
        year: z.number().int().min(MIN_YEAR).max(MAX_YEAR).describe(`Year (${MIN_YEAR}-${MAX_YEAR}).`),
        month: z.number().int().min(1).max(12).describe("Month (1-12)."),
        timeZone: timeZoneArg,
      }),
      annotations: readOnly,
    },
    async ({ year, month, timeZone }) => {
      try {
        const tz = checkTimeZone(timeZone ?? DEFAULT_TZ);
        return ok(monthCalendar(year, month, tz));
      } catch (e) {
        return fail(e);
      }
    },
  );

  return server;
}
