import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import MetaConnection from "../models/MetaConnection.js";
import MetaOAuthState from "../models/MetaOAuthState.js";
import Lead from "../models/Lead.js";

const graphVersion = process.env.META_GRAPH_VERSION || "v27.0";
const graphUrl = `https://graph.facebook.com/${graphVersion}`;
const requiredPermissions = "pages_show_list,pages_read_engagement,pages_manage_metadata,leads_retrieval,ads_management,business_management,whatsapp_business_management,whatsapp_business_messaging";

function config() {
  const { META_APP_ID, META_APP_SECRET, META_REDIRECT_URI, META_TOKEN_ENCRYPTION_KEY, META_WEBHOOK_VERIFY_TOKEN } = process.env;
  if (!META_APP_ID || !META_APP_SECRET || !META_REDIRECT_URI || !META_WEBHOOK_VERIFY_TOKEN) {
    throw Object.assign(new Error("Meta OAuth is not configured on the API server."), { status: 503 });
  }
  if (!/^[a-f\d]{64}$/i.test(META_TOKEN_ENCRYPTION_KEY || "")) {
    throw Object.assign(new Error("META_TOKEN_ENCRYPTION_KEY must be a 32-byte hex key."), { status: 503 });
  }
  return { META_APP_ID, META_APP_SECRET, META_REDIRECT_URI, META_TOKEN_ENCRYPTION_KEY, META_WEBHOOK_VERIFY_TOKEN };
}

function encryptToken(token) {
  const key = Buffer.from(config().META_TOKEN_ENCRYPTION_KEY, "hex");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);
  return `${iv.toString("hex")}:${cipher.getAuthTag().toString("hex")}:${encrypted.toString("hex")}`;
}

function decryptToken(value) {
  const [ivHex, tagHex, dataHex] = value.split(":");
  const decipher = createDecipheriv("aes-256-gcm", Buffer.from(config().META_TOKEN_ENCRYPTION_KEY, "hex"), Buffer.from(ivHex, "hex"));
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  return Buffer.concat([decipher.update(Buffer.from(dataHex, "hex")), decipher.final()]).toString("utf8");
}

async function graph(path, params = {}, method = "GET") {
  const url = new URL(`${graphUrl}/${path.replace(/^\//, "")}`);
  let body;
  if (method === "GET") for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  else body = new URLSearchParams(params);
  const response = await fetch(url, { method, headers: method === "GET" ? undefined : { "content-type": "application/x-www-form-urlencoded" }, body });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.error) throw Object.assign(new Error(data.error?.message || "Meta API request failed."), { status: 502 });
  return data;
}

const publicConnection = (connection) => ({
  connected: true,
  facebookName: connection.facebookName,
  connectedAt: connection.connectedAt,
  tokenExpiresAt: connection.tokenExpiresAt,
  pages: connection.pages.map(({ pageId, name, subscribed }) => ({ pageId, name, subscribed })),
  whatsappAccounts: (connection.whatsappAccounts || []).map(({ businessId, businessName, phoneNumbers, subscribed }) => ({ businessId, businessName, phoneNumbers, subscribed })),
});

export async function getMetaConnection(userId) {
  const connection = await MetaConnection.findOne({ userId });
  return connection ? publicConnection(connection) : { connected: false, pages: [] };
}

export async function createMetaOAuthUrl(userId) {
  const cfg = config();
  const state = randomBytes(32).toString("base64url");
  await MetaOAuthState.create({ stateHash: createHash("sha256").update(state).digest("hex"), userId, expiresAt: new Date(Date.now() + 10 * 60 * 1000) });
  const url = new URL(`https://www.facebook.com/${graphVersion}/dialog/oauth`);
  url.search = new URLSearchParams({ client_id: cfg.META_APP_ID, redirect_uri: cfg.META_REDIRECT_URI, state, response_type: "code", scope: requiredPermissions }).toString();
  return url.toString();
}

export async function completeMetaOAuth({ code, state }) {
  const cfg = config();
  if (!code || !state) throw Object.assign(new Error("Meta did not return the OAuth code and state."), { status: 400 });
  const stateHash = createHash("sha256").update(state).digest("hex");
  const oauthState = await MetaOAuthState.findOneAndDelete({ stateHash, expiresAt: { $gt: new Date() } });
  if (!oauthState) throw Object.assign(new Error("Meta connection request expired. Please try again."), { status: 400 });

  const shortToken = await graph("oauth/access_token", { client_id: cfg.META_APP_ID, client_secret: cfg.META_APP_SECRET, redirect_uri: cfg.META_REDIRECT_URI, code });
  const longToken = await graph("oauth/access_token", { grant_type: "fb_exchange_token", client_id: cfg.META_APP_ID, client_secret: cfg.META_APP_SECRET, fb_exchange_token: shortToken.access_token });
  const user = await graph("me", { fields: "id,name", access_token: longToken.access_token });
  const pageData = await graph("me/accounts", { fields: "id,name,access_token,tasks", limit: "100", access_token: longToken.access_token });
  if (!pageData.data?.length) throw Object.assign(new Error("No Facebook Pages were shared with LeadFlow. Select a Page with lead access and try again."), { status: 400 });

  const pages = [];
  for (const page of pageData.data) {
    const existing = await MetaConnection.findOne({ "pages.pageId": page.id, userId: { $ne: oauthState.userId } });
    if (existing) throw Object.assign(new Error(`The Page “${page.name}” is already connected to another LeadFlow account.`), { status: 409 });
    let subscribed = false;
    try {
      await graph(`${page.id}/subscribed_apps`, { subscribed_fields: "leadgen", access_token: page.access_token }, "POST");
      subscribed = true;
    } catch (error) {
      console.warn(`Meta lead webhook subscription failed for page ${page.id}:`, error.message);
    }
    pages.push({ pageId: page.id, name: page.name, accessToken: encryptToken(page.access_token), subscribed });
  }

  let whatsappAccounts = [];
  try {
    const businessData = await graph("me/businesses", { fields: "id,name,owned_whatsapp_business_accounts{id,name,phone_numbers{id,display_phone_number,verified_name}}", limit: "100", access_token: longToken.access_token });
    for (const business of businessData.data || []) {
      for (const account of business.owned_whatsapp_business_accounts?.data || []) {
        const existing = await MetaConnection.findOne({ "whatsappAccounts.businessId": account.id, userId: { $ne: oauthState.userId } });
        if (existing) throw Object.assign(new Error(`WhatsApp Business account “${account.name}” is already connected to another LeadFlow account.`), { status: 409 });
        let subscribed = false;
        try {
          await graph(`${account.id}/subscribed_apps`, { access_token: longToken.access_token }, "POST");
          subscribed = true;
        } catch (error) {
          console.warn(`WhatsApp webhook subscription failed for account ${account.id}:`, error.message);
        }
        whatsappAccounts.push({
          businessId: account.id,
          businessName: account.name || business.name || "WhatsApp Business",
          accessToken: encryptToken(longToken.access_token),
          phoneNumbers: (account.phone_numbers?.data || []).map((phone) => ({ phoneNumberId: phone.id, displayPhoneNumber: phone.display_phone_number, verifiedName: phone.verified_name })),
          subscribed,
        });
      }
    }
  } catch (error) {
    if (error.status === 409) throw error;
    console.warn("WhatsApp account discovery skipped:", error.message);
  }

  const expiresAt = longToken.expires_in ? new Date(Date.now() + Number(longToken.expires_in) * 1000) : undefined;
  const connection = await MetaConnection.findOneAndUpdate(
    { userId: oauthState.userId },
    { userId: oauthState.userId, facebookUserId: user.id, facebookName: user.name, pages, whatsappAccounts, tokenExpiresAt: expiresAt, connectedAt: new Date() },
    { upsert: true, new: true, runValidators: true },
  );
  return publicConnection(connection);
}

export async function disconnectMeta(userId) {
  const connection = await MetaConnection.findOne({ userId });
  if (!connection) return;
  for (const page of connection.pages) {
    try { await graph(`${page.pageId}/subscribed_apps`, { access_token: decryptToken(page.accessToken) }, "DELETE"); }
    catch (error) { console.warn(`Could not unsubscribe Meta Page ${page.pageId}:`, error.message); }
  }
  for (const account of connection.whatsappAccounts || []) {
    try { await graph(`${account.businessId}/subscribed_apps`, { access_token: decryptToken(account.accessToken) }, "DELETE"); }
    catch (error) { console.warn(`Could not unsubscribe WhatsApp account ${account.businessId}:`, error.message); }
  }
  await MetaConnection.deleteOne({ userId });
}

export async function verifyMetaWebhook(query) {
  const cfg = config();
  const token = query["hub.verify_token"];
  const challenge = query["hub.challenge"];
  const mode = query["hub.mode"];
  if (mode !== "subscribe" || typeof token !== "string" || typeof challenge !== "string") return null;
  const expected = Buffer.from(cfg.META_WEBHOOK_VERIFY_TOKEN);
  const actual = Buffer.from(token);
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
  return challenge;
}

export function verifyMetaSignature(rawBody, signature) {
  if (!rawBody || !signature || !process.env.META_APP_SECRET) return false;
  const expected = Buffer.from(`sha256=${createHmac("sha256", process.env.META_APP_SECRET).update(rawBody).digest("hex")}`);
  const actual = Buffer.from(signature);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

function leadFields(fieldData = []) {
  return Object.fromEntries(fieldData.map((field) => [field.name.toLowerCase(), field.values?.[0] || ""]));
}

export async function receiveMetaLeadWebhook(payload) {
  const changes = (payload.entry || []).flatMap((entry) => (entry.changes || []).map((change) => ({ pageId: entry.id, value: change.value, field: change.field })));
  for (const change of changes) {
    if (change.field !== "leadgen" || !change.value?.leadgen_id) continue;
    const connection = await MetaConnection.findOne({ "pages.pageId": String(change.value.page_id || change.pageId) });
    const page = connection?.pages.find((item) => item.pageId === String(change.value.page_id || change.pageId));
    if (!connection || !page) continue;
    const leadData = await graph(String(change.value.leadgen_id), { fields: "id,created_time,field_data,ad_id,form_id", access_token: decryptToken(page.accessToken) });
    const fields = leadFields(leadData.field_data);
    const name = fields.full_name || [fields.first_name, fields.last_name].filter(Boolean).join(" ") || "Meta lead";
    const phone = fields.phone_number || fields.phone || undefined;
    const email = fields.email || undefined;
    const exists = await Lead.findOne({ userId: connection.userId, sourceLeadId: String(leadData.id) });
    if (!exists) await Lead.create({ userId: connection.userId, name, phone, email, source: "Meta", campaign: fields.campaign_name || "Meta Lead Ads", sourceLeadId: String(leadData.id), sourceData: { leadId: leadData.id, pageId: page.pageId, formId: leadData.form_id, adId: leadData.ad_id, fieldData: leadData.field_data } });
  }

  if (payload.object === "whatsapp_business_account") {
    for (const entry of payload.entry || []) {
      const connection = await MetaConnection.findOne({ "whatsappAccounts.businessId": String(entry.id) });
      const account = connection?.whatsappAccounts.find((item) => item.businessId === String(entry.id));
      if (!connection || !account) continue;
      for (const change of entry.changes || []) {
        const phoneNumberId = String(change.value?.metadata?.phone_number_id || "");
        if (!account.phoneNumbers.some((phone) => phone.phoneNumberId === phoneNumberId)) continue;
        for (const message of change.value?.messages || []) {
          if (message.type !== "text" || !message.from || !message.id) continue;
          const exists = await Lead.findOne({ userId: connection.userId, sourceLeadId: String(message.id) });
          if (exists) continue;
          const contact = (change.value.contacts || []).find((item) => item.wa_id === message.from);
          await Lead.create({
            userId: connection.userId,
            name: contact?.profile?.name || message.from,
            phone: message.from,
            source: "WhatsApp",
            campaign: "WhatsApp inbound",
            sourceLeadId: String(message.id),
            sourceData: { messageId: message.id, phoneNumberId, message: message.text?.body || "", timestamp: message.timestamp },
          });
        }
      }
    }
  }
}
