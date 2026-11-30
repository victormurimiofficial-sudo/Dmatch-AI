import type { VercelRequest, VercelResponse } from "@vercel/node";

export default function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  if (req.method !== "GET") return res.status(405).json({ ok: false, error: "Method not allowed." });
  return res.status(200).json({ ok: true, service: "dmatch-api", runtime: "node", timestamp: new Date().toISOString() });
}
