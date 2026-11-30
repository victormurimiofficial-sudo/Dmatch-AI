import type { VercelRequest, VercelResponse } from "@vercel/node";

const MAX_XML = 1_000_000;
export default async function handler(req: VercelRequest,res: VercelResponse) {
  res.setHeader("Cache-Control","no-store, max-age=0");
  if(req.method!=="POST")return res.status(405).json({error:"Method not allowed."});
  const key=process.env.OPENAI_API_KEY;
  if(!key)return res.status(503).json({error:"Strategy AI is not configured yet. Add OPENAI_API_KEY to the Vercel Production environment, then redeploy."});
  const body=typeof req.body==="string"?JSON.parse(req.body):req.body??{};
  const xml=typeof body.xml==="string"?body.xml:"";
  const instructions=typeof body.instructions==="string"?body.instructions.trim():"";
  if(!xml||xml.length>MAX_XML||!/<xml\b/i.test(xml)||!/<\/xml\s*>/i.test(xml))return res.status(400).json({error:"Upload a valid Blockly XML workspace smaller than 1 MB."});
  if(instructions.length<12||instructions.length>5000)return res.status(400).json({error:"Provide strategy instructions between 12 and 5,000 characters."});
  try {
    const response=await fetch("https://api.openai.com/v1/chat/completions",{method:"POST",headers:{"Authorization":`Bearer ${key}`,"Content-Type":"application/json"},body:JSON.stringify({
      model:process.env.OPENAI_STRATEGY_MODEL||"gpt-4.1-mini",
      temperature:0.1,
      response_format:{type:"json_object"},
      messages:[
        {role:"system",content:"You are a careful Deriv DBot Blockly XML engineer. Modify the user's existing Deriv Blockly XML workspace according to their instructions. Preserve all unrelated blocks, block types, mutation attributes, field names, IDs, connections, variables, procedures and workspace structure. Never invent unsupported block types or convert the strategy to pseudocode. Return JSON with exactly two string properties: summary and xml. xml must be the complete XML document rooted in <xml> and contain no markdown fences. If the requested change cannot be represented safely using the supplied blocks, return the original XML unchanged and explain the limitation in summary. Do not claim a strategy was tested."},
        {role:"user",content:`File: ${String(body.filename||"strategy.xml").slice(0,160)}\n\nRequested changes:\n${instructions}\n\nOriginal Deriv Blockly XML:\n${xml}`}
      ]
    })});
    const data=await response.json() as any;
    if(!response.ok)throw new Error(data?.error?.message||"The AI provider rejected the request.");
    const content=data?.choices?.[0]?.message?.content;
    const parsed=typeof content==="string"?JSON.parse(content):null;
    const output=typeof parsed?.xml==="string"?parsed.xml:"";
    if(!output||output.length>MAX_XML||!/<xml\b/i.test(output)||!/<\/xml\s*>/i.test(output))return res.status(502).json({error:"The AI did not return a complete Blockly XML workspace. Please refine the instructions and try again."});
    return res.status(200).json({xml:output,summary:String(parsed.summary||"Modified XML generated.").slice(0,1200)});
  } catch(error) {
    return res.status(502).json({error:error instanceof Error?error.message:"Strategy AI generation failed."});
  }
}
