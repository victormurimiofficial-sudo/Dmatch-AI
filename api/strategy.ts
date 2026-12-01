import { createHmac, timingSafeEqual } from "crypto";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { validateBlocklyWorkspace } from "../src/lib/strategy-xml";

function hasWorkspaceAccess(req:VercelRequest,secret:string){
  const token=(req.headers.cookie??"").split(";").map(x=>x.trim()).find(x=>x.startsWith("dmatch_session="))?.slice("dmatch_session=".length);
  if(!token)return false;const [payload,supplied]=token.split(".");if(!payload||!supplied)return false;
  const expected=createHmac("sha256",secret).update(payload).digest();const actual=Buffer.from(supplied,"base64url");
  if(actual.length!==expected.length||!timingSafeEqual(actual,expected))return false;
  try{const data=JSON.parse(Buffer.from(payload,"base64url").toString("utf8"));return typeof data.username==="string"&&data.username.length>0&&data.accessGranted===true&&data.expires>Math.floor(Date.now()/1000);}catch{return false;}
}

export default async function handler(req: VercelRequest,res: VercelResponse) {
  res.setHeader("Cache-Control","no-store, max-age=0");
  if(req.method!=="POST")return res.status(405).json({error:"Method not allowed."});
  const secret=process.env.DMATCH_SESSION_SECRET??"";
  if(secret.length<32)return res.status(503).json({error:"Workspace session service is not configured."});
  if(!hasWorkspaceAccess(req,secret))return res.status(401).json({error:"Sign in and unlock the private workspace before using Strategy AI."});
  const key=process.env.OPENAI_API_KEY;
  if(!key)return res.status(503).json({error:"Strategy AI is not configured yet. Add OPENAI_API_KEY to the Vercel Production environment, then redeploy."});
  const body=typeof req.body==="string"?JSON.parse(req.body):req.body??{};
  const xml=typeof body.xml==="string"?body.xml:"";
  const instructions=typeof body.instructions==="string"?body.instructions.trim():"";
  if(!validateBlocklyWorkspace(xml).valid)return res.status(400).json({error:"Upload a well-formed Blockly XML workspace with at least one top-level block, smaller than 1 MB."});
  if(instructions.length<12||instructions.length>5000)return res.status(400).json({error:"Provide strategy instructions between 12 and 5,000 characters."});
  try {
    const response=await fetch("https://api.openai.com/v1/chat/completions",{method:"POST",headers:{"Authorization":`Bearer ${key}`,"Content-Type":"application/json"},body:JSON.stringify({
      model:process.env.OPENAI_STRATEGY_MODEL||"gpt-4.1-mini",
      temperature:0.1,
      response_format:{type:"json_object"},
      messages:[
        {role:"system",content:"You are a careful Deriv DBot Blockly XML engineer. Modify the user's existing Deriv Blockly XML workspace according to their instructions. Preserve all unrelated blocks, block types, mutation attributes, field names, IDs, connections, variables, procedures and workspace structure. Never invent unsupported block types or convert the strategy to pseudocode. Return JSON with exactly two string properties: summary and xml. xml must be the complete XML document rooted in <xml> and contain no markdown fences. If the requested change cannot be represented safely using the supplied blocks, return the original XML unchanged and explain the limitation in summary. Do not claim a strategy was tested, DBot compatibility is verified, or trading logic is safe; server validation checks XML syntax and basic workspace shape only."},
        {role:"user",content:`File: ${String(body.filename||"strategy.xml").slice(0,160)}\n\nRequested changes:\n${instructions}\n\nOriginal Deriv Blockly XML:\n${xml}`}
      ]
    })});
    const data=await response.json() as any;
    if(!response.ok)throw new Error(data?.error?.message||"The AI provider rejected the request.");
    const content=data?.choices?.[0]?.message?.content;
    const parsed=typeof content==="string"?JSON.parse(content):null;
    const output=typeof parsed?.xml==="string"?parsed.xml:"";
    if(!validateBlocklyWorkspace(output).valid)return res.status(502).json({error:"The AI did not return a well-formed Blockly workspace with a top-level block. Please refine the instructions and try again."});
    return res.status(200).json({xml:output,summary:String(parsed.summary||"Modified XML generated.").slice(0,1200)});
  } catch(error) {
    return res.status(502).json({error:error instanceof Error?error.message:"Strategy AI generation failed."});
  }
}
