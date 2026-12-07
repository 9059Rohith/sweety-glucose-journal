import { createApp } from "./app.js";
import { pool } from "./db.js";

await pool.query("SELECT 1 FROM readings LIMIT 1");
const port = Number(process.env.PORT || 4317);
const host = process.env.HOST || "127.0.0.1";
const server = createApp().listen(port, host, () =>
  console.log("Sweety listening at http://" + host + ":" + port),
);
function stop() {
  server.close(() => pool.end());
}
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
