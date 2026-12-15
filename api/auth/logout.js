const { cookie, json } = require("../_lib/auth");
module.exports = function handler(req, res) {
  if (req.method !== "POST") return json(res, 405, { ok: false, error: "Method not allowed" });
  res.setHeader("Set-Cookie", cookie("dispy_session", "", 0));
  return json(res, 200, { ok: true });
};
