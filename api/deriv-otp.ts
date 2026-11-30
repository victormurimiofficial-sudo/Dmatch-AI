import { createHmac, timingSafeEqual } from "crypto";
import type { VercelRequest, VercelResponse } from "@vercel/node";

function hasWorkspaceAccess(req:VercelRequest,secret:string){
  const token=(req.headers.cookie??"").split(";").map(x=>x.trim()).find(x=>x.startsWith("dmatch_session="))?.slice("dmatch_session=".length);
  if(!token)return false;
  const [payload,supplied]=token.split(".");
  if(!payload||!supplied)return false;
  const expected=createHmac("sha256",secret).update(payload).digest();
  const actual=Buffer.from(supplied,"base64url");
  if(actual.length!==expected.length||!timingSafeEqual(actual,expected))return false;
  try{
    const data=JSON.parse(Buffer.from(payload,"base64url").toString("utf8"));
    return typeof data.username==="string"&&data.accessGranted===true&&data.expires>Math.floor(Date.now()/1000);
  }catch{return false;}
}

export default async function handler(req:VercelRequest,res:VercelResponse){
  res.setHeader("Cache-Control","no-store, max-age=0");
  if(req.method!=="POST")return res.status(405).json({error:"Method not allowed."});
  const secret=process.env.DMATCH_SESSION_SECRET??"";
  if(secret.length<32)return res.status(503).json({error:"Workspace session service is not configured."});
  if(!hasWorkspaceAccess(req,secret))return res.status(401).json({error:"Sign in and unlock Dmatch before connecting a trading account."});
  const body=typeof req.body==="string"?JSON.parse(req.body):req.body??{};
  const token=typeof body.token==="string"?body.token.trim():"";
  const appId=typeof body.appId==="string"?body.appId.trim():"";
  const accountId=typeof body.accountId==="string"?body.accountId.trim():"";
  if(token.length<20||token.length>4096)return res.status(400).json({error:"Enter a valid Deriv personal access token."});
  if(!/^\d{3,12}$/.test(appId))return res.status(400).json({error:"Enter your numeric Deriv application ID."});
  if(!/^[A-Z0-9]{5,32}$/.test(accountId))return res.status(400).json({error:"Enter the Deriv account ID shown in your account."});
  try{
    const response=await fetch(`https://api.derivws.com/trading/v1/options/accounts/${encodeURIComponent(accountId)}/otp`,{
      method:"POST",
      headers:{"Authorization":`Bearer ${token}`,"Deriv-App-ID":appId,"Content-Type":"application/json"}
    });
    const data=await response.json() as {data?:{url?:string};error?:{message?:string};message?:string};
    if(!response.ok||typeof data.data?.url!=="string")return res.status(response.status===401||response.status===403?response.status:502).json({error:data.error?.message??data.message??"Deriv could not authorize this account. Check the token, account ID, app ID and trade scope."});
    return res.status(200).json({url:data.data.url});
  }catch{
    return res.status(502).json({error:"Could not reach Deriv authorization. Please retry."});
  }
}
