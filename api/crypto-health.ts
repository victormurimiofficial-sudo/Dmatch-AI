import type { VercelRequest, VercelResponse } from "@vercel/node";
import { createHmac } from "crypto";

export default function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  if (req.method !== "GET") return res.status(405).json({ ok: false });
  const digest = createHmac("sha256", "health-check").update("dmatch").digest("hex");
  return res.status(200).json({ ok: true, cryptoAvailable: digest.length === 64 });
}
