import dotenv from "dotenv";
import { fileURLToPath } from "node:url";

dotenv.config({ path: fileURLToPath(new URL("./.env", import.meta.url)) });
const [{ default: app }, { connectDB }] = await Promise.all([
  import("./app.js"),
  import("./config/db.js"),
]);
await connectDB();

const PORT = process.env.PORT || 5000;
app.listen(PORT, () =>
  console.log(`LeadFlow API running on http://localhost:${PORT}`),
);
