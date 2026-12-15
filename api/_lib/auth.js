const crypto = require("node:crypto");
const COOKIE_NAME = "dispy_session";
const STATE_COOKIE = "dispy_oauth_state";
const SESSION_TTL = 7 * 24 * 60 * 60;
const CLIENT_ID = process.env.DISCORD_CLIENT_ID || "1582234479693398059";
const REDIRECT_URI = process.env.DISCORD_REDIRECT_URI || "https://dispycord.vercel.app/api/auth/discord/callback";
function sessionSecret() {
  const value = process.env.DISPY_SESSION_SECRET;
  if (!value || value.length < 32) throw new Error("DISPY_SESSION_SECRET must contain at least 32 characters.");
  return value;
}
function parseCookies(req) {
  return Object.fromEntries(String(req.headers.cookie || "").split(";").map(part => {
    const index = part.indexOf("=");
    return index < 0 ? ["", ""] : [part.slice(0, index).trim(), decodeURIComponent(part.slice(index + 1).trim())];
  }).filter(([key]) => key));
}
function sign(payload) {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const input = header + "." + body;
  return input + "." + crypto.createHmac("sha256", sessionSecret()).update(input).digest("base64url");
}
function verify(token) {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const input = parts[0] + "." + parts[1];
  const expected = crypto.createHmac("sha256", sessionSecret()).update(input).digest();
  let actual;
  try { actual = Buffer.from(parts[2], "base64url"); } catch { return null; }
  if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) return null;
  let payload;
  try { payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8")); } catch { return null; }
  if (payload.iss !== "dispy" || !payload.sub || !Number.isFinite(payload.exp) || payload.exp <= Math.floor(Date.now() / 1000)) return null;
  return payload;
}
function tokenFromRequest(req) {
  const auth = String(req.headers.authorization || "");
  if (/^Bearer\s+/i.test(auth)) return auth.replace(/^Bearer\s+/i, "").trim();
  return parseCookies(req)[COOKIE_NAME] || "";
}
function cookie(name, value, maxAge) {
  return name + "=" + encodeURIComponent(value) + "; Path=/; Max-Age=" + maxAge + "; HttpOnly; Secure; SameSite=Lax";
}
function json(res, status, data) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(data));
}
function cors(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Vary", "Origin");
  if (req.method === "OPTIONS") { res.statusCode = 204; res.end(); return true; }
  return false;
}
module.exports = { COOKIE_NAME, STATE_COOKIE, SESSION_TTL, CLIENT_ID, REDIRECT_URI, sessionSecret, parseCookies, sign, verify, tokenFromRequest, cookie, json, cors };
