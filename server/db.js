import pg from "pg";
import { readFile } from "node:fs/promises";

export const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
export async function migrate(db = pool) {
  await db.query(
    await readFile(new URL("../db/schema.sql", import.meta.url), "utf8"),
  );
}

const clock = new Intl.DateTimeFormat("en-CA", {
  timeZone: process.env.JOURNAL_TIMEZONE || "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
export function today() {
  return clock.format(new Date());
}
