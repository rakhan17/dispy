const crypto = require("node:crypto");
const { CLIENT_ID, STATE_COOKIE, REDIRECT_URI, cookie } = require("../_lib/auth");
module.exports = async function handler(req, res) {
  if (req.method !== "GET") { res.statusCode = 405; return res.end("Method not allowed"); }
  if (!process.env.DISCORD_CLIENT_SECRET || !process.env.DISPY_SESSION_SECRET || !CLIENT_ID) {
    res.writeHead(302, { Location: "/connect?error=oauth_not_configured", "Cache-Control": "no-store" });
    return res.end();
  }
  const state = crypto.randomBytes(32).toString("hex");
  res.setHeader("Set-Cookie", cookie(STATE_COOKIE, state, 600));
  const params = new URLSearchParams({ client_id: CLIENT_ID, response_type: "code", redirect_uri: REDIRECT_URI, scope: "identify", state });
  res.writeHead(302, { Location: "https://discord.com/oauth2/authorize?" + params.toString(), "Cache-Control": "no-store" });
  res.end();
};
