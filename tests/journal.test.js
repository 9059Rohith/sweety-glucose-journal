import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import pg from "pg";
import bcrypt from "bcrypt";
import { createApp } from "../server/app.js";
import { migrate, pool } from "../server/db.js";
import { readingError } from "../shared/journal.js";

const schema = "test_" + randomUUID().replaceAll("-", "");
let db, server, origin, alice, bob;
async function request(path, method = "GET", data, cookie) {
  const response = await fetch(origin + "/api" + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body: data === undefined ? undefined : JSON.stringify(data),
  });
  return {
    status: response.status,
    cookie: response.headers.get("set-cookie")?.split(";")[0],
    body: response.status === 204 ? null : await response.json(),
  };
}
function createReading(cookie, day, slot, value) {
  return request("/readings", "POST", { day, slot, value }, cookie);
}
function report(date, period, cookie = alice) {
  return request(
    "/reports?period=" + period + "&date=" + date,
    "GET",
    undefined,
    cookie,
  );
}
before(async () => {
  await pool.query("CREATE SCHEMA " + schema);
  db = new pg.Pool({
    connectionString: process.env.DATABASE_URL,
    options: "-c search_path=" + schema,
  });
  await migrate(db);
  server = createApp(db).listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  origin = "http://127.0.0.1:" + server.address().port;
  const signup = (name) =>
    request("/auth/register", "POST", {
      name,
      email: name + "@example.test",
      password: "Test-Password-42",
    });
  alice = (await signup("Alice")).cookie;
  bob = (await signup("Bob")).cookie;
  assert.ok(alice && bob);
});
after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  if (db) await db.end();
  await pool.query("DROP SCHEMA IF EXISTS " + schema + " CASCADE");
  await pool.end();
});

test("registration normalizes email, hashes passwords and rejects duplicate addresses", async () => {
  const {
    rows: [user],
  } = await db.query("SELECT * FROM users WHERE email=$1", [
    "alice@example.test",
  ]);
  assert.equal(
    await bcrypt.compare("Test-Password-42", user.password_hash),
    true,
  );
  const duplicate = await request("/auth/register", "POST", {
    name: "Another",
    email: " ALICE@EXAMPLE.TEST ",
    password: "AnotherPassword",
  });
  assert.equal(duplicate.status, 409);
  assert.equal(
    (
      await request("/auth/login", "POST", {
        email: "alice@example.test",
        password: "wrong",
      })
    ).status,
    401,
  );
});

test("a signed-out session loses access immediately", async () => {
  const login = await request("/auth/login", "POST", {
    email: "Alice@example.test",
    password: "Test-Password-42",
  });
  assert.equal(login.status, 200);
  assert.equal(
    (await request("/auth/logout", "POST", undefined, login.cookie)).status,
    204,
  );
  assert.equal(
    (await request("/readings", "GET", undefined, login.cookie)).status,
    401,
  );
});

test("input rejects missing values, fractions, out-of-range numbers, invalid slots and future dates", async () => {
  for (const value of [null, "", 39, 601, 98.5, "100"])
    assert.equal(
      (await createReading(alice, "2024-01-10", "fasting", value)).status,
      400,
    );
  assert.equal(
    (await createReading(alice, "2023-02-29", "lunch", 100)).status,
    400,
  );
  assert.equal(
    (await createReading(alice, "2099-01-01", "dinner", 100)).status,
    400,
  );
  assert.equal(
    (await createReading(alice, "2024-01-10", "noon", 100)).status,
    400,
  );
  for (const value of [40, 600])
    assert.equal(
      readingError({ day: "2024-02-29", slot: "lunch", value }, "2024-02-29"),
      "",
    );
});

test("concurrent duplicate writes result in one reading and a full day rejects a fifth", async () => {
  const day = "2024-06-15";
  const writes = await Promise.all([
    createReading(alice, day, "fasting", 98),
    createReading(alice, day, "fasting", 99),
  ]);
  assert.deepEqual(writes.map((r) => r.status).sort(), [201, 409]);
  for (const slot of ["breakfast", "lunch", "dinner"])
    assert.equal((await createReading(alice, day, slot, 120)).status, 201);
  assert.match(
    (await createReading(alice, day, "lunch", 115)).body.error,
    /only 4/,
  );
  assert.equal((await report(day, "daily")).body.count, 4);
});

test("edits preserve uniqueness and ownership, and deletes are private", async () => {
  const day = "2024-08-03";
  const { body: r } = await createReading(alice, day, "fasting", 100);
  await createReading(alice, day, "breakfast", 120);
  const path = "/readings/" + r.id;
  assert.equal(
    (await request(path, "PUT", { day, slot: "breakfast", value: 150 }, alice))
      .status,
    409,
  );
  assert.equal(
    (await request(path, "PUT", { day, slot: "lunch", value: 150 }, bob))
      .status,
    404,
  );
  assert.equal((await request(path, "DELETE", undefined, bob)).status, 404);
  assert.equal((await report(day, "daily", bob)).body.count, 0);
  assert.equal(
    (await request("/readings", "GET", undefined, bob)).body.readings.length,
    0,
  );
  assert.equal(
    (await request(path, "PUT", { day, slot: "lunch", value: 145 }, alice)).body
      .value,
    145,
  );
  assert.equal((await request(path, "DELETE", undefined, alice)).status, 204);
  assert.equal((await report(day, "daily")).body.count, 1);
});

test("reports include exact boundaries, one-decimal mean, leap day and year rollover", async () => {
  for (const [day, slot, value] of [
    ["2023-12-31", "dinner", 201],
    ["2024-01-01", "fasting", 40],
    ["2024-01-02", "lunch", 101],
    ["2024-01-02", "dinner", 101],
    ["2024-01-03", "fasting", 600],
    ["2024-02-29", "lunch", 119],
  ])
    assert.equal((await createReading(alice, day, slot, value)).status, 201);
  const daily = (await report("2024-01-02", "daily")).body;
  assert.deepEqual(
    daily.readings.map((r) => r.slot),
    ["lunch", "dinner"],
  );
  const mtd = (await report("2024-01-02", "mtd")).body;
  assert.deepEqual(
    [mtd.start, mtd.finish, mtd.count, mtd.lowest, mtd.highest, mtd.average],
    ["2024-01-01", "2024-01-02", 3, 40, 101, 80.7],
  );
  const previous = (await report("2024-01-02", "monthly")).body;
  assert.deepEqual(
    [previous.start, previous.finish, previous.count],
    ["2023-12-01", "2023-12-31", 1],
  );
  assert.equal(
    (await report("2024-03-10", "monthly")).body.finish,
    "2024-02-29",
  );
  const empty = (await report("2020-01-01", "daily")).body;
  assert.deepEqual(
    [empty.count, empty.average, empty.lowest, empty.highest],
    [0, null, null, null],
  );
});

test("pagination is deterministic and rejects invalid parameters", async () => {
  const first = (
    await request("/readings?limit=1&page=1", "GET", undefined, alice)
  ).body;
  const second = (
    await request("/readings?limit=1&page=2", "GET", undefined, alice)
  ).body;
  assert.equal(first.readings.length, 1);
  assert.notEqual(first.readings[0].id, second.readings[0].id);
  assert.equal(
    (await request("/readings?limit=0", "GET", undefined, alice)).status,
    400,
  );
});
