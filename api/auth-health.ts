import type { VercelRequest, VercelResponse } from "@vercel/node";
import { accessKeyConfigured, credentialsConfigured, sessionConfigured } from "../server/auth";

export default function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  if (req.method !== "GET") return res.status(405).json({ ok: false });
  return res.status(200).json({
    ok: true,
    moduleLoaded: true,
    sessionConfigured: sessionConfigured(),
    accessKeyConfigured: accessKeyConfigured(),
    credentialsConfigured: credentialsConfigured()
  });
}
