import { randomBytes, createHash } from "node:crypto";
import bcrypt from "bcrypt";
import { Router } from "express";
import { rateLimit } from "express-rate-limit";

const cookie = "sweety_session";
const options = {
  httpOnly: true,
  sameSite: "strict",
  secure: process.env.NODE_ENV === "production",
  path: "/",
};
const digest = (token) => createHash("sha256").update(token).digest("hex");

export function authentication(db) {
  const router = Router();
  const throttle = rateLimit({
    windowMs: 900_000,
    limit: 30,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: { error: "Too many attempts. Try again in 15 minutes." },
  });

  async function signIn(req, res, user, status) {
    const token = randomBytes(32).toString("hex");
    await db.query(
      `DELETE FROM sessions WHERE expires_at <= now() OR token_hash=$1`,
      [digest(req.cookies[cookie] || "")],
    );
    await db.query(
      `INSERT INTO sessions(token_hash,user_id,expires_at) VALUES ($1,$2,now()+interval '7 days')`,
      [digest(token), user.id],
    );
    res.cookie(cookie, token, { ...options, maxAge: 7 * 86400_000 });
    res.status(status).json({ id: user.id, name: user.name });
  }

  router.post("/register", throttle, async (req, res) => {
    const { name, email, password } = req.body || {};
    if (typeof name !== "string" || !name.trim() || name.trim().length > 80)
      return res
        .status(400)
        .json({ error: "Enter a name between 1 and 80 characters." });
    if (
      typeof email !== "string" ||
      email.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
    )
      return res.status(400).json({ error: "Enter a valid email address." });
    if (
      typeof password !== "string" ||
      password.length < 8 ||
      Buffer.byteLength(password) > 72
    )
      return res
        .status(400)
        .json({
          error:
            "Use at least 8 characters and at most 72 bytes for your password.",
        });
    const hash = await bcrypt.hash(password, 12);
    const { rows } = await db.query(
      `INSERT INTO users(name,email,password_hash) VALUES ($1,$2,$3)
      ON CONFLICT(email) DO NOTHING RETURNING id,name`,
      [name.trim(), email.trim().toLowerCase(), hash],
    );
    if (!rows.length)
      return res
        .status(409)
        .json({ error: "An account already uses this email." });
    await signIn(req, res, rows[0], 201);
  });

  router.post("/login", throttle, async (req, res) => {
    const { email, password } = req.body || {};
    if (
      typeof email !== "string" ||
      typeof password !== "string" ||
      Buffer.byteLength(password) > 72
    )
      return res.status(401).json({ error: "Email or password is incorrect." });
    const {
      rows: [user],
    } = await db.query(
      "SELECT id,name,password_hash FROM users WHERE email=$1",
      [email.trim().toLowerCase()],
    );
    if (!user || !(await bcrypt.compare(password, user.password_hash)))
      return res.status(401).json({ error: "Email or password is incorrect." });
    await signIn(req, res, user, 200);
  });

  router.post("/logout", async (req, res) => {
    await db.query("DELETE FROM sessions WHERE token_hash=$1", [
      digest(req.cookies[cookie] || ""),
    ]);
    res.clearCookie(cookie, options).sendStatus(204);
  });

  async function identify(req, res, next) {
    const token = req.cookies[cookie];
    if (token) {
      const { rows } = await db.query(
        `SELECT u.id,u.name FROM users u JOIN sessions s ON u.id=s.user_id
        WHERE s.token_hash=$1 AND s.expires_at > now()`,
        [digest(token)],
      );
      req.user = rows[0];
    }
    next();
  }
  return { router, identify };
}
