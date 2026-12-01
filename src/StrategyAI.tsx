import { useState, type ChangeEvent, type FormEvent } from "react";
import { Download, FileCode2, Sparkles, Upload, X } from "lucide-react";
import { validateBlocklyWorkspace } from "./lib/strategy-xml";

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
    const validation=validateBlocklyWorkspace(text);
    if(!validation.valid){setError(validation.reason);e.target.value="";return;}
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
      const validation=validateBlocklyWorkspace(data.xml);
      if(!validation.valid)throw new Error(`The AI response failed XML workspace checks (${validation.reason}). Your original file has not been changed.`);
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
    <div className="strategy-heading"><div><span className="eyebrow">DERIV BLOCKLY WORKSHOP</span><h1>DBot XML Studio</h1><p>Upload an existing bot, describe a change, then download a separate XML file for review in DBot.</p></div><span className="strategy-tag"><Sparkles size={14}/> AI WORKFLOW</span></div>
    <form className="strategy-layout" onSubmit={generate}>
      <div className="strategy-card">
        <div className="strategy-step"><span>01</span><div><b>Upload your original bot</b><small>Deriv DBot / Blockly XML · up to 1 MB</small></div></div>
        <label className="strategy-drop" htmlFor="strategy-xml"><Upload size={22}/><b>{file?file.name:"Choose a Deriv XML file"}</b><small>{file?"File loaded and ready for instructions":"Select an exported .xml workspace"}</small><input id="strategy-xml" type="file" accept=".xml,text/xml,application/xml" onChange={choose}/></label>
        {file&&<button className="strategy-remove" type="button" onClick={()=>{setFile(null);setSource("");setResult("");}}><X size={13}/> Remove file</button>}
        <div className="strategy-step strategy-step-gap"><span>02</span><div><b>Describe the change</b><small>Be specific about entry, exit, risk and conditions.</small></div></div>
        <button className="strategy-preset" type="button" onClick={()=>setInstructions("Preserve my existing strategy, market, stake, duration, risk settings and all unrelated blocks. Add a clear entry trigger for Digit Matches: the bot must use the target digit as the DIGITMATCH barrier and only purchase after the entry condition is true. Keep the contract duration at 1 tick unless the existing bot explicitly uses another duration. Do not add martingale, increase stake after a loss, or change the money-management logic. Use only valid Deriv Blockly block types and preserve valid connections and variables. If this trigger cannot be represented safely with the blocks in this workspace, leave the original XML unchanged and explain what is missing.")}>Add Dmatch entry-trigger brief <Sparkles size={13}/></button><textarea className="strategy-instructions" value={instructions} onChange={e=>setInstructions(e.target.value)} placeholder="Describe exactly when the bot should enter. Example: preserve my current bot and add a one-tick Digit Matches entry trigger for the target digit. Do not alter my stake or risk rules." rows={7}/>
        <div className="strategy-note"><b>Syntax checks only — DBot compatibility is not verified</b><span>Validation checks XML structure, not Deriv block types, connections, strategy logic or trading safety. Import into DBot and inspect every block; then test in the simulator and on a demo account.</span></div>
        <button className="strategy-generate" type="submit" disabled={busy||!file}>{busy?<><span className="strategy-spinner"/> Analysing and modifying XML…</>:<><Sparkles size={16}/> Generate modified strategy</>}</button>
        {error&&<div className="strategy-error" role="alert">{error}</div>}
      </div>
      <div className="strategy-card strategy-output">
        <div className="strategy-step"><span>03</span><div><b>Review your generated bot</b><small>Download a separate XML file; your original stays untouched.</small></div></div>
        {result?<><div className="strategy-success"><FileCode2 size={19}/><div><b>XML syntax checks passed — compatibility not verified</b><small>AI summary (unverified): {summary}</small></div></div><pre className="strategy-preview">{result.slice(0,9000)}{result.length>9000?"\n… preview truncated; full file is available in download.":""}</pre><button className="strategy-download" type="button" onClick={download}><Download size={16}/> Download modified XML</button><a className="strategy-open-deriv" href="https://app.deriv.com/bot" target="_blank" rel="noreferrer">Open Deriv Bot to import this XML <span>↗</span></a></>:<div className="strategy-empty"><FileCode2 size={30}/><b>Your modified workspace will appear here</b><p>Upload a bot, describe the exact changes, then generate. No preview-only upload: the AI returns an XML file you can download.</p></div>}
      </div>
    </form>
    <p className="strategy-disclaimer">AI-generated strategies can contain logic errors. Validate the XML in Deriv DBot, use the simulator, and test on a demo account before any live use.</p>
  </section>;
}
