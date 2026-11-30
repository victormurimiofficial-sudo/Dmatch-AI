import type { VercelRequest, VercelResponse } from "@vercel/node";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  if (req.method !== "GET") return res.status(405).json({ ok: false, error: "Method not allowed." });
  try {
    const auth = await import("../server/auth");
    return res.status(200).json({
      ok: true,
      service: "dmatch-auth-runtime",
      sessionConfigured: auth.sessionConfigured(),
      accessKeyConfigured: auth.accessKeyConfigured(),
      credentialsConfigured: auth.credentialsConfigured()
    });
  } catch (error) {
    console.error("DMATCH auth module load failed:", error instanceof Error ? error.message : "Unknown error");
    return res.status(500).json({
      ok: false,
      service: "dmatch-auth-runtime",
      error: error instanceof Error ? error.message : "Auth module failed to load"
    });
  }
}
