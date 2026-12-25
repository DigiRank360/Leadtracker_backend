import { createHmac, timingSafeEqual } from "node:crypto";

export function signToken(userId) {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32)
    throw new Error(
      "JWT_SECRET must be set to a random value of at least 32 characters.",
    );
  const payload = Buffer.from(
    JSON.stringify({
      sub: String(userId),
      exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 7,
    }),
  ).toString("base64url");
  const signature = createHmac("sha256", secret)
    .update(payload)
    .digest("base64url");
  return `${payload}.${signature}`;
}

export function requireAuth(req, res, next) {
  const token = req.get("authorization")?.replace(/^Bearer\s+/i, "");
  try {
    if (!token || !process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32)
      throw new Error("token");
    const [payload, signature] = token.split(".");
    const expected = createHmac("sha256", process.env.JWT_SECRET)
      .update(payload)
      .digest();
    const actual = Buffer.from(signature, "base64url");
    if (expected.length !== actual.length || !timingSafeEqual(expected, actual))
      throw new Error("signature");
    const data = JSON.parse(Buffer.from(payload, "base64url").toString());
    if (!data.sub || data.exp < Date.now() / 1000) throw new Error("expired");
    req.userId = data.sub;
    next();
  } catch {
    res.status(401).json({ message: "Please sign in to continue." });
  }
}
