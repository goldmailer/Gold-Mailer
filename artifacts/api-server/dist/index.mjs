import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Proxy to root server.js for seamless Render deployment compatibility
await import(path.resolve(__dirname, "../../../server.js"));
