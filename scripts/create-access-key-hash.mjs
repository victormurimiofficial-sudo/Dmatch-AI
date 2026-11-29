import { createHmac } from "node:crypto";

const secret = process.env.DMATCH_SESSION_SECRET ?? "";
const accessKey = process.env.DMATCH_ACCESS_KEY ?? "";

if (secret.length < 32) {
  throw new Error("Set DMATCH_SESSION_SECRET to its existing random value (at least 32 characters).");
}
if (!/^\d{4}$/.test(accessKey)) {
  throw new Error("Set DMATCH_ACCESS_KEY to the four-digit key you want to use.");
}

const digest = createHmac("sha256", secret).update(accessKey).digest("hex");
process.stdout.write(`DMATCH_ACCESS_KEY_HASH=${digest}\n`);
