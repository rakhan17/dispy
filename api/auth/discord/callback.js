const { CLIENT_ID, STATE_COOKIE, REDIRECT_URI, SESSION_TTL, parseCookies, sign, cookie, sessionSecret } = require("../../_lib/auth");
module.exports = async function handler(req, res) {
  const clearState = cookie(STATE_COOKIE, "", 0);
  try {
    if (req.method !== "GET") { res.statusCode = 405; return res.end("Method not allowed"); }
    if (!process.env.DISCORD_CLIENT_SECRET) throw new Error("OAuth is not configured.");
    const query = req.query || {};
    const stateCookie = parseCookies(req)[STATE_COOKIE];
    if (!query.code || !query.state || !stateCookie || query.state !== stateCookie) throw new Error("OAuth state validation failed.");
    sessionSecret();
    const tokenResponse = await fetch("https://discord.com/api/oauth2/token", {
      method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ client_id: CLIENT_ID, client_secret: process.env.DISCORD_CLIENT_SECRET, grant_type: "authorization_code", code: String(query.code), redirect_uri: REDIRECT_URI })
    });
    const tokenData = await tokenResponse.json();
    if (!tokenResponse.ok || !tokenData.access_token) throw new Error("Discord token exchange failed.");
    const userResponse = await fetch("https://discord.com/api/users/@me", { headers: { Authorization: "Bearer " + tokenData.access_token } });
    const user = await userResponse.json();
    if (!userResponse.ok || !user.id) throw new Error("Unable to read Discord account identity.");
    const now = Math.floor(Date.now() / 1000);
    const session = sign({ iss: "dispy", sub: String(user.id), username: String(user.username || ""), global_name: String(user.global_name || ""), avatar: user.avatar ? "https://cdn.discordapp.com/avatars/" + user.id + "/" + user.avatar + ".png?size=256" : null, iat: now, exp: now + SESSION_TTL });
    res.setHeader("Set-Cookie", [clearState, cookie("dispy_session", session, SESSION_TTL)]);
    res.writeHead(302, { Location: "/connect?connected=1", "Cache-Control": "no-store" });
    res.end();
  } catch (error) {
    res.setHeader("Set-Cookie", clearState);
    res.writeHead(302, { Location: "/connect?error=oauth_failed", "Cache-Control": "no-store" });
    res.end();
  }
};
