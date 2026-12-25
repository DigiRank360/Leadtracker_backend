import mongoose from "mongoose";
const leadSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", index: true },
    name: { type: String, required: true, trim: true },
    phone: { type: String, index: true },
    email: { type: String, lowercase: true, trim: true },
    source: { type: String, default: "Manual" },
    campaign: String,
    status: {
      type: String,
      enum: [
        "New",
        "Contacted",
        "Hot",
        "Follow-up",
        "Qualified",
        "Converted",
        "Lost",
      ],
      default: "New",
    },
    priority: { type: String, enum: ["cold", "warm", "hot"], default: "warm" },
    assignedTo: String,
    client: String,
    city: String,
    tags: [String],
    notes: [{ text: String, createdAt: { type: Date, default: Date.now } }],
    nextFollowUp: Date,
    sourceData: { type: mongoose.Schema.Types.Mixed, default: {} },
    sourceLeadId: { type: String, index: true },
    whatsappOptIn: { type: Boolean, default: false },
  },
  { timestamps: true },
);
export default mongoose.model("Lead", leadSchema);
