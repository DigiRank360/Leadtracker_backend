import { completeMetaOAuth, createMetaOAuthUrl, disconnectMeta, getMetaConnection, receiveMetaLeadWebhook, verifyMetaSignature, verifyMetaWebhook } from "../services/metaService.js";

const clientUrl = () => process.env.CLIENT_URL || "http://localhost:5173";

export async function status(req, res, next) {
  try { res.json(await getMetaConnection(req.userId)); } catch (error) { next(error); }
}

export async function connect(req, res, next) {
  try { res.json({ url: await createMetaOAuthUrl(req.userId) }); } catch (error) { next(error); }
}

export async function callback(req, res) {
  try {
    if (req.query.error) throw Object.assign(new Error("Facebook authorization was cancelled."), { status: 400 });
    await completeMetaOAuth({ code: req.query.code, state: req.query.state });
    res.redirect(`${clientUrl()}/integrations?meta=connected`);
  } catch (error) {
    const status = error.status === 409 ? "page_in_use" : "error";
    res.redirect(`${clientUrl()}/integrations?meta=${status}&message=${encodeURIComponent(error.message || "Meta connection failed.")}`);
  }
}

export async function disconnect(req, res, next) {
  try { await disconnectMeta(req.userId); res.json({ connected: false }); } catch (error) { next(error); }
}

export function webhookVerification(req, res) {
  try {
    const challenge = verifyMetaWebhook(req.query);
    if (challenge === null) return res.sendStatus(403);
    return res.status(200).send(challenge);
  } catch { return res.sendStatus(503); }
}

export async function webhookNotification(req, res) {
  if (!verifyMetaSignature(req.rawBody, req.get("x-hub-signature-256"))) return res.sendStatus(401);
  try {
    await receiveMetaLeadWebhook(req.body || {});
    return res.sendStatus(200);
  } catch (error) {
    console.error("Meta lead webhook processing failed:", error.message);
    return res.sendStatus(500);
  }
}
