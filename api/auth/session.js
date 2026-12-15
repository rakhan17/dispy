const { tokenFromRequest, verify, json, cors } = require("../_lib/auth");
module.exports = function handler(req, res) {
  if (cors(req, res)) return;
  if (req.method !== "GET") return json(res, 405, { authenticated: false, error: "Method not allowed" });
  try {
    const session = verify(tokenFromRequest(req));
    if (!session) return json(res, 401, { authenticated: false });
    return json(res, 200, { authenticated: true, user: { id: session.sub, username: session.username, global_name: session.global_name, avatar: session.avatar }, expires_at: session.exp });
  } catch {
    return json(res, 503, { authenticated: false, error: "Session verification is not configured." });
  }
};
