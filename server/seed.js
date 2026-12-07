import bcrypt from "bcrypt";
import { pool, today } from "./db.js";

const client = await pool.connect();
try {
  await client.query("BEGIN");
  const email = "demo@sweety.example";
  const password = "JournalDemo2026";
  const hash = await bcrypt.hash(password, 12);
  await client.query(
    "INSERT INTO users(name, email, password_hash) VALUES ($1,$2,$3) ON CONFLICT(email) DO NOTHING",
    ["Demo user", email, hash],
  );
  const {
    rows: [user],
  } = await client.query("SELECT id, password_hash FROM users WHERE email=$1", [
    email,
  ]);
  if (!(await bcrypt.compare(password, user.password_hash)))
    throw new Error("The demo email belongs to another account.");
  // A reproducible variation across days, with a partially filled journal today.
  await client.query(
    `
    INSERT INTO readings(user_id, day, slot, value)
    SELECT $1, $2::date - n, slot, base_value + (n * 7 % 15)
    FROM generate_series(0, 65) n
    CROSS JOIN (VALUES ('fasting',98),('breakfast',134),('lunch',148),('dinner',123)) AS s(slot,base_value)
    WHERE (n=0 AND slot <> 'dinner') OR (n>0 AND n % 5 <> 0)
    ON CONFLICT(user_id,day,slot) DO NOTHING`,
    [user.id, today()],
  );
  await client.query("COMMIT");
  console.log("Demo journal ready.");
} catch (err) {
  await client.query("ROLLBACK");
  throw err;
} finally {
  client.release();
  await pool.end();
}
