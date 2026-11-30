import { useState, type ChangeEvent, type FormEvent } from "react";
import { Download, FileCode2, Sparkles, Upload, X } from "lucide-react";

export default function StrategyAI() {
  const [file,setFile]=useState<File|null>(null);
  const [source,setSource]=useState("");
  const [instructions,setInstructions]=useState("");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [result,setResult]=useState("");
  const [summary,setSummary]=useState("");
  const choose=async(e:ChangeEvent<HTMLInputElement>)=>{
    const next=e.target.files?.[0]; if(!next)return;
    setError("");setResult("");setSummary("");
    if(!next.name.toLowerCase().endsWith(".xml")){setError("Upload a Deriv DBot XML file (.xml).");e.target.value="";return;}
    if(next.size>1024*1024){setError("The XML file must be smaller than 1 MB.");e.target.value="";return;}
    const text=await next.text();
    if(!/<xml\b/i.test(text)||!/<\/xml\s*>/i.test(text)){setError("This does not look like a complete Blockly XML workspace.");e.target.value="";return;}
    setFile(next);setSource(text);
  };
  const generate=async(e:FormEvent)=>{
    e.preventDefault();setError("");setResult("");setSummary("");
    if(!source||!file){setError("Upload your original Deriv Blockly XML first.");return;}
    if(instructions.trim().length<12){setError("Describe the strategy change in a little more detail.");return;}
    setBusy(true);
    try{
      const response=await fetch("/api/strategy",{method:"POST",headers:{"Content-Type":"application/json"},credentials:"same-origin",body:JSON.stringify({xml:source,instructions:instructions.trim(),filename:file.name})});
      const data=await response.json().catch(()=>({}));
      if(!response.ok)throw new Error(data.error||"The strategy service could not complete the request.");
      if(typeof data.xml!=="string"||!/<xml\b/i.test(data.xml)||!/<\/xml\s*>/i.test(data.xml))throw new Error("The AI response was not a valid Blockly XML workspace. Your original file has not been changed.");
      setResult(data.xml);setSummary(typeof data.summary==="string"?data.summary:"The modified Blockly XML is ready for review.");
    }catch(err){setError(err instanceof Error?err.message:"Unable to generate the modified strategy.");}
    finally{setBusy(false);}
  };
  const download=()=>{
    if(!result)return;
    const blob=new Blob([result],{type:"text/xml;charset=utf-8"});
    const url=URL.createObjectURL(blob);const a=document.createElement("a");
    a.href=url;a.download=(file?.name.replace(/\.xml$/i,"")||"deriv-strategy")+"-modified.xml";
    document.body.appendChild(a);a.click();a.remove();URL.revokeObjectURL(url);
  };
  return <section className="strategy-page">
    <div className="strategy-heading"><div><span className="eyebrow">DERIV BLOCKLY WORKSHOP</span><h1>Strategy AI</h1><p>Modify an existing Deriv DBot strategy using plain-language instructions.</p></div><span className="strategy-tag"><Sparkles size={14}/> AI WORKFLOW</span></div>
    <form className="strategy-layout" onSubmit={generate}>
      <div className="strategy-card">
        <div className="strategy-step"><span>01</span><div><b>Upload your original bot</b><small>Deriv DBot / Blockly XML · up to 1 MB</small></div></div>
        <label className="strategy-drop" htmlFor="strategy-xml"><Upload size={22}/><b>{file?file.name:"Choose a Deriv XML file"}</b><small>{file?"File loaded and ready for instructions":"Select an exported .xml workspace"}</small><input id="strategy-xml" type="file" accept=".xml,text/xml,application/xml" onChange={choose}/></label>
        {file&&<button className="strategy-remove" type="button" onClick={()=>{setFile(null);setSource("");setResult("");}}><X size={13}/> Remove file</button>}
        <div className="strategy-step strategy-step-gap"><span>02</span><div><b>Describe the change</b><small>Be specific about entry, exit, risk and conditions.</small></div></div>
        <textarea className="strategy-instructions" value={instructions} onChange={e=>setInstructions(e.target.value)} placeholder="Example: Keep the existing market and contract type. Add a 3-tick confirmation before entry, limit consecutive losses to 2, and stop trading after 5 wins. Preserve all unrelated blocks." rows={7}/>
        <div className="strategy-note"><b>Compatibility first</b><span>The AI is instructed to preserve the existing workspace and Deriv block structure. Always open the downloaded XML in DBot and inspect it before running.</span></div>
        <button className="strategy-generate" type="submit" disabled={busy||!file}>{busy?<><span className="strategy-spinner"/> Analysing and modifying XML…</>:<><Sparkles size={16}/> Generate modified strategy</>}</button>
        {error&&<div className="strategy-error" role="alert">{error}</div>}
      </div>
      <div className="strategy-card strategy-output">
        <div className="strategy-step"><span>03</span><div><b>Review your generated bot</b><small>Download a separate XML file; your original stays untouched.</small></div></div>
        {result?<><div className="strategy-success"><FileCode2 size={19}/><div><b>Modified Blockly XML ready</b><small>{summary}</small></div></div><pre className="strategy-preview">{result.slice(0,9000)}{result.length>9000?"\n… preview truncated; full file is available in download.":""}</pre><button className="strategy-download" type="button" onClick={download}><Download size={16}/> Download modified XML</button></>:<div className="strategy-empty"><FileCode2 size={30}/><b>Your modified workspace will appear here</b><p>Upload a bot, describe the exact changes, then generate. No preview-only upload: the AI returns an XML file you can download.</p></div>}
      </div>
    </form>
    <p className="strategy-disclaimer">AI-generated strategies can contain logic errors. Validate the XML in Deriv DBot, use the simulator, and test on a demo account before any live use.</p>
  </section>;
}
