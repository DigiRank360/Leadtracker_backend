import { Router } from "express";
import { callback, connect, disconnect, status, webhookNotification, webhookVerification } from "../controllers/metaController.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();
router.get("/connect", requireAuth, connect);
router.get("/status", requireAuth, status);
router.delete("/connection", requireAuth, disconnect);
router.get("/callback", callback);
router.get("/webhook", webhookVerification);
router.post("/webhook", webhookNotification);
export default router;
