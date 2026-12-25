import mongoose from "mongoose";

const metaConnectionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    facebookUserId: { type: String, required: true },
    facebookName: { type: String, default: "Facebook account" },
    pages: [{
      pageId: { type: String, required: true },
      name: { type: String, required: true },
      accessToken: { type: String, required: true },
      subscribed: { type: Boolean, default: false },
    }],
    whatsappAccounts: [{
      businessId: { type: String, required: true },
      businessName: { type: String, default: "WhatsApp Business" },
      accessToken: { type: String, required: true },
      phoneNumbers: [{ phoneNumberId: String, displayPhoneNumber: String, verifiedName: String }],
      subscribed: { type: Boolean, default: false },
    }],
    tokenExpiresAt: Date,
    connectedAt: { type: Date, default: Date.now },
  },
  { timestamps: true },
);

metaConnectionSchema.index({ "pages.pageId": 1 }, { unique: true, sparse: true });
metaConnectionSchema.index({ "whatsappAccounts.businessId": 1 }, { unique: true, sparse: true });
export default mongoose.model("MetaConnection", metaConnectionSchema);
