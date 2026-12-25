import mongoose from "mongoose";

const metaOAuthStateSchema = new mongoose.Schema({
  stateHash: { type: String, required: true, unique: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  expiresAt: { type: Date, required: true, expires: 0 },
});

export default mongoose.model("MetaOAuthState", metaOAuthStateSchema);
