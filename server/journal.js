import { Router } from "express";
import { periods, slots, readingError, validDate } from "../shared/journal.js";
import { today } from "./db.js";

const fields = "id, to_char(day, 'YYYY-MM-DD') AS day, slot, value";
const slotOrder =
  "array_position(ARRAY['fasting','breakfast','lunch','dinner'], slot)";

export function journal(db) {
  const router = Router();
  router.param("id", (req, res, next, id) => {
    if (!/^\d+$/.test(id) || Number(id) > 2147483647)
      return res.status(404).json({ error: "Reading not found." });
    next();
  });

  async function save(req, res) {
    const { day, slot, value } = req.body || {};
    const error = readingError({ day, slot, value }, today());
    if (error) return res.status(400).json({ error });
    const args = [req.user.id, day, slot, value];
    const editing = req.method === "PUT";
    try {
      const result = editing
        ? await db.query(
            `UPDATE readings SET day=$2,slot=$3,value=$4 WHERE user_id=$1 AND id=$5 RETURNING ${fields}`,
            [...args, req.params.id],
          )
        : await db.query(
            `INSERT INTO readings(user_id,day,slot,value) VALUES ($1,$2,$3,$4) RETURNING ${fields}`,
            args,
          );
      if (!result.rowCount)
        return res.status(404).json({ error: "Reading not found." });
      res.status(editing ? 200 : 201).json(result.rows[0]);
    } catch (err) {
      if (err.code !== "23505") throw err;
      const {
        rows: [result],
      } = await db.query(
        "SELECT count(*)::int AS count FROM readings WHERE user_id=$1 AND day=$2",
        args.slice(0, 2),
      );
      res
        .status(409)
        .json({
          error:
            !editing && result.count === 4
              ? "You can add only 4 readings per day."
              : "You already have a reading for " +
                slots[slot] +
                " on this date.",
        });
    }
  }
  router.post("/readings", save);
  router.put("/readings/:id", save);
  router.delete("/readings/:id", async (req, res) => {
    const result = await db.query(
      "DELETE FROM readings WHERE user_id=$1 AND id=$2",
      [req.user.id, req.params.id],
    );
    if (!result.rowCount)
      return res.status(404).json({ error: "Reading not found." });
    res.sendStatus(204);
  });

  router.get("/readings", async (req, res) => {
    const { page = "1", limit = "20" } = req.query;
    if (
      ![page, limit].every(
        (v) => typeof v === "string" && /^[1-9]\d*$/.test(v),
      ) ||
      +limit > 100 ||
      +page > 1_000_000
    )
      return res
        .status(400)
        .json({ error: "Use a positive page and a limit between 1 and 100." });
    const result = await db.query(
      `SELECT ${fields} FROM readings WHERE user_id=$1
      ORDER BY day DESC,${slotOrder} LIMIT $2 OFFSET $3`,
      [req.user.id, +limit, (+page - 1) * +limit],
    );
    res.json({ page: +page, limit: +limit, readings: result.rows });
  });

  router.get("/reports", async (req, res) => {
    const { date, period } = req.query;
    if (!validDate(date) || date > today() || !Object.hasOwn(periods, period))
      return res
        .status(400)
        .json({
          error: "Choose a valid report period and a date up to today.",
        });
    const {
      rows: [range],
    } = await db.query(
      `
      SELECT to_char(CASE $2 WHEN 'daily' THEN d WHEN 'mtd' THEN m ELSE m - interval '1 month' END,'YYYY-MM-DD') AS start,
             to_char(CASE $2 WHEN 'monthly' THEN m - interval '1 day' ELSE d END,'YYYY-MM-DD') AS finish
      FROM (SELECT $1::date AS d, date_trunc('month',$1::date)::date AS m) bounds`,
      [date, period],
    );
    const { rows } = await db.query(
      `SELECT ${fields} FROM readings WHERE user_id=$1 AND day BETWEEN $2 AND $3
      ORDER BY day,${slotOrder}`,
      [req.user.id, range.start, range.finish],
    );
    const values = rows.map((r) => r.value);
    const count = values.length;
    res.json({
      ...range,
      readings: rows,
      count,
      highest: count ? Math.max(...values) : null,
      lowest: count ? Math.min(...values) : null,
      average: count
        ? Number((values.reduce((a, b) => a + b, 0) / count).toFixed(1))
        : null,
    });
  });
  return router;
}
