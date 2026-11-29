import type { VercelRequest, VercelResponse } from "@vercel/node";
import { sessionConfigured, noStore, readSession } from "../server/auth";
export default function handler(req: VercelRequest, res: VercelResponse) {
  noStore(res);
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed." });
  if (!sessionConfigured()) return res.status(503).json({ authenticated: false, configured: false });
  const session = readSession(req);
  if (!session) return res.status(200).json({ authenticated: false, configured: true });
  return res.status(200).json({ authenticated: true, accessGranted: session.accessGranted, username: session.username, expires: session.expires });
}
