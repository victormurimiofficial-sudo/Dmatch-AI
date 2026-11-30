import type { VercelRequest, VercelResponse } from "@vercel/node";

export default function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  if (req.method !== "GET") return res.status(405).json({ ok: false });

  const sessionSecret = process.env.DMATCH_SESSION_SECRET ?? "";
  const accessKeyHash = process.env.DMATCH_ACCESS_KEY_HASH ?? "";

  return res.status(200).json({
    ok: true,
    moduleLoaded: true,
    sessionConfigured: sessionSecret.length >= 32,
    accessKeyConfigured: /^[a-f0-9]{64}$/i.test(accessKeyHash),
    credentialsConfigured: Boolean(process.env.DMATCH_USERNAME && process.env.DMATCH_PASSWORD)
  });
}
