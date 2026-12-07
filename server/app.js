import express from "express";
import cookieParser from "cookie-parser";
import { fileURLToPath } from "node:url";
import { pool, today } from "./db.js";
import { authentication } from "./auth.js";
import { journal } from "./journal.js";

export function createApp(db = pool) {
  const app = express();
  app.disable("x-powered-by");
  const auth = authentication(db);
  app.use("/api", (req, res, next) => {
    res.set("Cache-Control", "no-store");
    if (
      !["GET", "HEAD", "OPTIONS"].includes(req.method) &&
      req.get("sec-fetch-site") === "cross-site"
    )
      return res
        .status(403)
        .json({ error: "Open your journal to make changes." });
    next();
  });
  app.use(express.json({ limit: "8kb" }), cookieParser());
  app.use("/api/auth", auth.router);
  app.use("/api", auth.identify);
  app.get("/api/session", (req, res) =>
    res.json({ user: req.user || null, today: today() }),
  );
  app.use(
    "/api",
    (req, res, next) =>
      req.user
        ? next()
        : res.status(401).json({ error: "Sign in to open your journal." }),
    journal(db),
  );
  app.use("/api", (_req, res) =>
    res.status(404).json({ error: "Endpoint not found." }),
  );
  app.use(express.static(fileURLToPath(new URL("../dist/", import.meta.url))));
  app.use((err, _req, res, _next) => {
    if (err.status === 400 || err.status === 413)
      return res.status(err.status).json({ error: "Invalid request body." });
    console.error("Request failed:", err.code || err.name);
    res
      .status(500)
      .json({ error: "Unable to complete this request. Please try again." });
  });
  return app;
}
