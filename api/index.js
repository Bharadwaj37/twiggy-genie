// Vercel serverless entrypoint for the Express app (Commerce API + MCP + Genie chat).
// The static React app is served by Vercel from web/dist; /api/*, /mcp and /health
// are rewritten here by vercel.json. Requires `npm run build` (server/dist) first.
import { createApp } from "../server/dist/index.js";

const app = createApp();

export default function handler(req, res) {
  return app(req, res);
}
