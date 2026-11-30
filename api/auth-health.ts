import type { VercelRequest, VercelResponse } from "@vercel/node";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  if (req.method !== "GET") return res.status(405).json({ ok: false });
  try {
    const auth = await import("../server/auth");
    return res.status(200).json({
      ok: true,
      moduleLoaded: true,
      sessionConfigured: auth.sessionConfigured(),
      accessKeyConfigured: auth.accessKeyConfigured(),
      credentialsConfigured: auth.credentialsConfigured()
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown module error";
    console.error("DMATCH auth module diagnostic:", message, error instanceof Error ? error.stack : "");
    return res.status(200).json({ ok: false, moduleLoaded: false, diagnostic: message });
  }
}
