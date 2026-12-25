# Meta Lead Ads connection

LeadFlow uses one Meta Developer App, while every LeadFlow user authorizes their own Facebook account. The API stores each user's selected Page access tokens encrypted and assigns lead webhooks to the matching workspace.

## API environment

Copy `.env.example` to `.env` and set these values on the backend only:

- `META_APP_ID` and `META_APP_SECRET`: from the Meta Developer App.
- `META_REDIRECT_URI`: exact OAuth callback URL registered in the Meta app. Local default: `http://localhost:5000/api/meta/callback`.
- `META_WEBHOOK_VERIFY_TOKEN`: a random string used for Meta's webhook verification handshake.
- `META_TOKEN_ENCRYPTION_KEY`: 32 random bytes encoded as 64 hex characters. Generate one with `openssl rand -hex 32`. Back it up securely and keep it unchanged.
- `META_GRAPH_VERSION`: Graph API version used by this app.

Do not put the App Secret, Page tokens, or encryption key in frontend variables. The frontend only needs `VITE_API_URL`.

## Meta Developer App setup

1. Add Facebook Login and Webhooks products to the app.
2. Add the callback URL from `META_REDIRECT_URI` to Valid OAuth Redirect URIs.
3. Request `pages_show_list`, `pages_read_engagement`, `pages_manage_metadata`, `leads_retrieval`, `ads_management`, `business_management`, `whatsapp_business_management`, and `whatsapp_business_messaging`. Live use requires the relevant Meta app review/advanced access and Page/WhatsApp business permissions.
4. In Webhooks, configure the Page object's `leadgen` field and the WhatsApp Business Account object's message fields to `https://YOUR_API_HOST/api/meta/webhook`, using the exact `META_WEBHOOK_VERIFY_TOKEN`.
5. Deploy the API on HTTPS, then users sign into LeadFlow and select **Connect Facebook** under Integrations. They authorize their own account; pages with lead permissions are subscribed automatically.

The API callback and webhook paths are `/api/meta/callback` and `/api/meta/webhook`. New Meta leads and inbound WhatsApp text message contacts are saved with the authorized LeadFlow user ID and deduplicated by provider ID. Disconnect removes the saved Meta and WhatsApp account connection.

Meta OAuth availability, required permissions, and lead access depend on the app's review status and each user's Page/business permissions. Broadcast sending still needs a WhatsApp message-template, opt-in, and send API workflow; this connection currently handles account discovery and incoming text leads.
