import mongoose from "mongoose";
export async function connectDB() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log("MongoDB connected");
  } catch (e) {
    console.error("MongoDB connection failed:", e.message);
    console.log(
      "Server continues in demo mode. Add MONGODB_URI to enable persistence.",
    );
  }
}
