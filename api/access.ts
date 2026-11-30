import { createHmac, timingSafeEqual } from "crypto";
import type { VercelRequest, VercelResponse } from "@vercel/node";
const TTL = 8 * 60 * 60;
function readAccount(req: VercelRequest, secret: string) {
 const token=(req.headers.cookie??"").split(";").map(x=>x.trim()).find(x=>x.startsWith("dmatch_session="))?.slice("dmatch_session=".length);
 if(!token)return null;const [payload,supplied]=token.split(".");if(!payload||!supplied)return null;
 const expected=createHmac("sha256",secret).update(payload).digest();const actual=Buffer.from(supplied,"base64url");
 if(actual.length!==expected.length||!timingSafeEqual(actual,expected))return null;
 try{const d=JSON.parse(Buffer.from(payload,"base64url").toString("utf8"));return typeof d.username==="string"&&d.username&&d.expires>Math.floor(Date.now()/1000)?d:null;}catch{return null;}
}
export default function handler(req: VercelRequest,res: VercelResponse){
 res.setHeader("Cache-Control","no-store, max-age=0");
 if(req.method!=="POST")return res.status(405).json({error:"Method not allowed."});
 const secret=process.env.DMATCH_SESSION_SECRET??"",hash=process.env.DMATCH_ACCESS_KEY_HASH??"";
 if(secret.length<32)return res.status(503).json({error:"Account session service is not configured."});
 if(!/^[a-f0-9]{64}$/i.test(hash))return res.status(503).json({error:"Workspace access key is not configured."});
 const account=readAccount(req,secret);if(!account)return res.status(401).json({error:"Sign in to your account first."});
 const body=typeof req.body==="string"?JSON.parse(req.body):req.body??{};const code=typeof body.code==="string"?body.code:"";
 const supplied=createHmac("sha256",secret).update(code).digest(),expected=Buffer.from(hash,"hex");
 if(!/^\d{4}$/.test(code)||supplied.length!==expected.length||!timingSafeEqual(supplied,expected))return res.status(401).json({error:"That access key is not valid."});
 const expires=Math.floor(Date.now()/1000)+TTL;const payload=Buffer.from(JSON.stringify({username:account.username,expires,accessGranted:true})).toString("base64url");
 const signature=createHmac("sha256",secret).update(payload).digest("base64url");const secure=String(req.headers["x-forwarded-proto"]??"").split(",")[0].trim()==="https";
 res.setHeader("Set-Cookie",`dmatch_session=${payload}.${signature}; HttpOnly${secure?"; Secure":""}; SameSite=Lax; Path=/; Max-Age=${TTL}`);
 return res.status(200).json({authenticated:true,accessGranted:true});
}
