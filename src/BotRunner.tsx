import { useEffect, useRef, useState } from "react";
import { Activity, AlertTriangle, Bot, CheckCircle2, CircleStop, LockKeyhole, Play, ShieldCheck, Wifi, XCircle } from "lucide-react";
import type { Signal } from "./types";
import { isSignalFresh } from "./lib/scanner";

// Live ordering stays disabled until feed freshness, proposal timing, and settlement are independently verified.
const LIVE_EXECUTION_ENABLED = false;

type Props={signal:Signal|null;visible:boolean};
type Pending={resolve:(value:any)=>void;reject:(error:Error)=>void;timer:number};
type TradeRow={id:string;symbol:string;digit:number;stake:number;status:string;profit?:number};

export default function BotRunner({signal,visible}:Props){
  const [token,setToken]=useState("");
  const [appId,setAppId]=useState("129344");
  const [accountId,setAccountId]=useState("");
  const [stake,setStake]=useState("1");
  const [maxTrades,setMaxTrades]=useState("3");
  const [stopLoss,setStopLoss]=useState("5");
  const [autoEntry,setAutoEntry]=useState(false);
  const [connected,setConnected]=useState(false);
  const [connecting,setConnecting]=useState(false);
  const [currency,setCurrency]=useState("USD");
  const [balance,setBalance]=useState<number|null>(null);
  const [sessionPnl,setSessionPnl]=useState(0);
  const [tradeCount,setTradeCount]=useState(0);
  const [activeTrade,setActiveTrade]=useState("");
  const [message,setMessage]=useState("Connect a Deriv account to enable Digit Matches execution.");
  const [error,setError]=useState("");
  const [history,setHistory]=useState<TradeRow[]>([]);
  const socket=useRef<WebSocket|null>(null);
  const requestId=useRef(0);
  const pending=useRef<Map<number,Pending>>(new Map());
  const processed=useRef<Set<string>>(new Set());
  const inFlight=useRef(false);
  const autoRef=useRef(autoEntry);
  const limitsRef=useRef({maxTrades:3,stopLoss:5});
  useEffect(()=>{autoRef.current=autoEntry;},[autoEntry]);
  useEffect(()=>{limitsRef.current={maxTrades:Math.max(1,Number(maxTrades)||1),stopLoss:Math.max(.01,Number(stopLoss)||.01)};},[maxTrades,stopLoss]);

  const request=(payload:Record<string,unknown>)=>new Promise<any>((resolve,reject)=>{
    const ws=socket.current;
    if(!ws||ws.readyState!==WebSocket.OPEN){reject(new Error("Deriv trading connection is not open."));return;}
    const id=++requestId.current;
    const timer=window.setTimeout(()=>{pending.current.delete(id);reject(new Error("Deriv did not respond in time. No retry was sent."));},12000);
    pending.current.set(id,{resolve,reject,timer});
    ws.send(JSON.stringify({...payload,req_id:id}));
  });

  useEffect(()=>{
    const ws=socket.current;
    if(ws)ws.close();
    return()=>{socket.current?.close();socket.current=null;pending.current.forEach(p=>{clearTimeout(p.timer);p.reject(new Error("Connection closed."));});pending.current.clear();};
  },[]);

  const connect=async()=>{
    setError("");setConnecting(true);setMessage("Requesting a secure Deriv trading session…");
    try{
      if(!token.trim()||!accountId.trim()||!appId.trim())throw new Error("Enter your Deriv token, application ID and account ID.");
      const response=await fetch("/api/deriv-otp",{method:"POST",headers:{"Content-Type":"application/json"},credentials:"same-origin",body:JSON.stringify({token:token.trim(),appId:appId.trim(),accountId:accountId.trim()})});
      const data=await response.json().catch(()=>({}));
      if(!response.ok||typeof data.url!=="string")throw new Error(data.error??"Deriv authorization failed.");
      const ws=new WebSocket(data.url);socket.current=ws;
      await new Promise<void>((resolve,reject)=>{
        const timeout=window.setTimeout(()=>reject(new Error("Deriv connection timed out.")),15000);
        ws.onopen=()=>{clearTimeout(timeout);resolve();};
        ws.onerror=()=>{clearTimeout(timeout);reject(new Error("Could not open the authenticated Deriv connection."));};
        ws.onclose=()=>{setConnected(false);setMessage("Deriv connection closed.");};
        ws.onmessage=(event)=>{
          let msg:any;try{msg=JSON.parse(String(event.data));}catch{return;}
          if(typeof msg.req_id==="number"){
            const item=pending.current.get(msg.req_id);
            if(item){clearTimeout(item.timer);pending.current.delete(msg.req_id);if(msg.error)item.reject(new Error(msg.error.message??"Deriv request failed."));else item.resolve(msg);}
          }
          const contract=msg.proposal_open_contract;
          if(contract&&typeof contract==="object"){
            const profit=Number(contract.profit);
            if(Number.isFinite(profit))setActiveTrade(String(contract.contract_id??""));
            if(Boolean(contract.is_sold)||Boolean(contract.is_expired)||contract.status==="won"||contract.status==="lost"){
              const finalProfit=Number.isFinite(profit)?profit:0;
              setSessionPnl(v=>v+finalProfit);
              setHistory(old=>old.map(row=>row.id===String(contract.contract_id)?{...row,status:finalProfit>=0?"WON":"LOST",profit:finalProfit}:row));
              setActiveTrade("");
              const subId=msg.subscription?.id??contract.subscription?.id;
              if(subId&&socket.current?.readyState===WebSocket.OPEN)socket.current.send(JSON.stringify({forget:subId}));
            }
          }
        };
      });
      setMessage("Authenticated with Deriv. Reading account balance…");
      const bal=await request({balance:1});
      const details=bal.balance??{};
      setCurrency(String(details.currency??"USD"));
      setBalance(Number.isFinite(Number(details.balance))?Number(details.balance):null);
      setMessage("Deriv trading connection is ready. Auto-entry is off until you enable it.");setConnected(true);
      setToken("");
    }catch(e){setError(e instanceof Error?e.message:"Unable to connect to Deriv.");setMessage("Connection not ready.");socket.current?.close();socket.current=null;setConnected(false);}
    finally{setConnecting(false);}
  };

  const disconnect=()=>{
    socket.current?.close();socket.current=null;
    pending.current.forEach(p=>{clearTimeout(p.timer);p.reject(new Error("Disconnected."));});pending.current.clear();
    setConnected(false);setAutoEntry(false);setMessage("Deriv account disconnected. Auto-entry disabled.");
  };

  const executeSignal=async(target:Signal)=>{
    if(!LIVE_EXECUTION_ENABLED){setError("Live order placement is disabled pending independent safety verification.");setMessage("No order was sent.");return;}
    if(inFlight.current||!socket.current||socket.current.readyState!==WebSocket.OPEN)return;
    if(!isSignalFresh(target)){setError("This signal is expired or stale. Wait for a fresh Dmatch observation.");return;}
    if(activeTrade){setError("Wait for the open contract to settle before another entry.");return;}
    if(tradeCount>=limitsRef.current.maxTrades){setAutoEntry(false);setError("Session trade limit reached. Review your results before restarting.");return;}
    if(sessionPnl<=-limitsRef.current.stopLoss){setAutoEntry(false);setError("Session stop-loss limit reached. Auto-entry has been stopped.");return;}
    const amount=Number(stake);
    if(!Number.isFinite(amount)||amount<=0){setError("Enter a valid stake greater than zero.");return;}
    if(sessionPnl-amount < -limitsRef.current.stopLoss){setAutoEntry(false);setError("This stake is larger than the remaining session loss allowance. Reduce the stake or review the session.");return;}
    inFlight.current=true;setError("");setMessage(`Requesting a fresh ${target.digit} Matches price for ${target.symbol}…`);
    try{
      const quote=await request({proposal:1,amount,basis:"stake",contract_type:"DIGITMATCH",currency,duration:1,duration_unit:"t",barrier:String(target.digit),underlying_symbol:target.symbol});
      const proposal=quote.proposal;
      if(!proposal?.id||!Number.isFinite(Number(proposal.ask_price)))throw new Error("Deriv did not return a valid Digit Matches proposal.");
      if(!LIVE_EXECUTION_ENABLED||!isSignalFresh(target))throw new Error("The signal expired while the proposal was pending. No buy was sent.");
      const purchased=await request({buy:String(proposal.id),price:Number(proposal.ask_price)});
      const contract=purchased.buy;
      if(!contract?.contract_id)throw new Error("Deriv did not confirm a purchased contract.");
      const id=String(contract.contract_id);
      setTradeCount(n=>n+1);setActiveTrade(id);
      setHistory(old=>[{id,symbol:target.symbol,digit:target.digit,stake:amount,status:"OPEN"},...old].slice(0,20));
      setMessage(`Digit Matches ${target.digit} purchased on ${target.symbol}. Waiting for settlement.`);
      await request({proposal_open_contract:1,contract_id:Number(id),subscribe:1});
    }catch(e){setError(e instanceof Error?e.message:"Digit Matches entry failed.");setMessage("No confirmed entry was recorded.");}
    finally{inFlight.current=false;}
  };

  useEffect(()=>{
    if(!signal||!autoRef.current||!connected||processed.current.has(signal.id))return;
    processed.current.add(signal.id);
    void executeSignal(signal);
  },[signal?.id,connected,autoEntry]);

  const stopReached=sessionPnl<=-Math.max(.01,Number(stopLoss)||.01);
  const tradeLimitReached=tradeCount>=Math.max(1,Number(maxTrades)||1);
  return <section className={`bot-runner ${visible?"":"bot-runner-hidden"}`}>
    <div className="bot-runner-heading"><div><span className="eyebrow">DERIV EXECUTION ENGINE</span><h1>Digit Match Bot</h1><p>One signal engine · one execution rule · Digit Matches only</p></div><span className={`bot-connection-state ${connected?"is-connected":""}`}><i/>{connected?"ACCOUNT READY":"NOT CONNECTED"}</span></div>
    <div className="bot-runner-grid">
      <article className="bot-runner-card">
        <div className="bot-card-title"><div><span className="eyebrow">ACCOUNT CONNECTION</span><h2>Deriv authorisation</h2></div><LockKeyhole size={18}/></div>
        {!connected?<><label>Personal access token</label><input type="password" autoComplete="off" value={token} onChange={e=>setToken(e.target.value)} disabled={!LIVE_EXECUTION_ENABLED} placeholder="Live trading connection disabled pending safety review"/><div className="bot-two-fields"><div><label>Application ID</label><input value={appId} onChange={e=>setAppId(e.target.value)} inputMode="numeric" placeholder="Deriv App ID"/></div><div><label>Deriv account ID</label><input value={accountId} onChange={e=>setAccountId(e.target.value.toUpperCase())} autoCapitalize="characters" placeholder="e.g. CR… / VRTC…"/></div></div><button className="bot-primary-action" disabled={connecting||!LIVE_EXECUTION_ENABLED} onClick={()=>void connect()}>{!LIVE_EXECUTION_ENABLED?"Live execution disabled":connecting?"Connecting securely…":"Connect Deriv account"} <Wifi size={16}/></button><small className="bot-security-note">Live Deriv account connection and order placement are disabled pending independent safety verification. Do not enter an account token.</small></>:<><div className="bot-account-summary"><CheckCircle2 size={19}/><div><b>{accountId}</b><small>{currency} account · authenticated trading session</small></div><button onClick={disconnect}>Disconnect</button></div><div className="bot-balance-row"><span>ACCOUNT BALANCE</span><b>{balance===null?"—":balance.toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2})} {currency}</b></div></>}
        {error&&<div className="bot-error"><AlertTriangle size={14}/>{error}</div>}
        <div className="bot-status-line"><span className={connected?"live-dot":"idle-dot"}/>{message}</div>
      </article>
      <article className="bot-runner-card">
        <div className="bot-card-title"><div><span className="eyebrow">ENTRY RULES</span><h2>Execution settings</h2></div><Bot size={19}/></div>
        <div className="bot-entry-rule"><span>ENTRY SOURCE</span><b>Dmatch AI qualifying signal</b><small>Uses the exact market and predicted match digit from the shared 1,000 / 100 tick model.</small></div>
        <div className="bot-two-fields"><div><label>Stake per entry ({currency})</label><input type="number" min="0.35" step="0.01" value={stake} onChange={e=>setStake(e.target.value)}/></div><div><label>Maximum trades / session</label><input type="number" min="1" max="100" step="1" value={maxTrades} onChange={e=>setMaxTrades(e.target.value)}/></div></div>
        <label>Stop trading after session loss ({currency})</label><input type="number" min="0.01" step="0.01" value={stopLoss} onChange={e=>setStopLoss(e.target.value)}/>
        <label className="bot-auto-toggle"><input type="checkbox" checked={autoEntry} onChange={e=>setAutoEntry(e.target.checked)} disabled={!LIVE_EXECUTION_ENABLED||!connected||stopReached||tradeLimitReached}/><span><b>Enable automatic entry</b><small>Live auto-entry is disabled pending independent safety verification.</small></span></label>
        <div className="bot-risk-note"><ShieldCheck size={15}/><span>No martingale. One open contract at a time. Auto-entry stops at your session trade or loss limit. Losses remain possible.</span></div>
        {signal&&<button className="bot-manual-action" disabled={!LIVE_EXECUTION_ENABLED||!connected||!!activeTrade||inFlight.current||!isSignalFresh(signal)} onClick={()=>void executeSignal(signal)}><Play size={15}/> Execute latest signal · {signal.symbol} · MATCH {signal.digit}</button>}
      </article>
      <article className="bot-runner-card bot-session-card">
        <div className="bot-card-title"><div><span className="eyebrow">SESSION MONITOR</span><h2>Execution activity</h2></div><Activity size={18}/></div>
        <div className="bot-session-stats"><div><span>TRADES PLACED</span><b>{tradeCount} / {maxTrades}</b></div><div><span>SESSION P&L</span><b className={sessionPnl>=0?"positive":"negative"}>{sessionPnl.toFixed(2)} {currency}</b></div><div><span>OPEN CONTRACT</span><b>{activeTrade||"None"}</b></div></div>
        {(stopReached||tradeLimitReached)&&<div className="bot-halt"><CircleStop size={15}/>{stopReached?"Session loss limit reached.":"Session trade limit reached."} Automatic entries are halted.</div>}
        <div className="bot-trade-history">{history.length?history.map(row=><div className="bot-trade-row" key={row.id}><div><b>{row.symbol} · MATCH {row.digit}</b><small>Stake {row.stake.toFixed(2)} {currency} · #{row.id}</small></div><span className={row.status==="WON"?"positive":row.status==="LOST"?"negative":""}>{row.status}{row.profit===undefined?"":` · ${row.profit.toFixed(2)}`}</span></div>):<div className="bot-empty-history"><XCircle size={19}/><span>No contracts placed in this session.</span></div>}</div>
      </article>
    </div>
    <p className="bot-disclaimer">Automated trading can lose money; this engine cannot prevent losses or guarantee an advantage. Start on a Deriv demo account. The trade cap and stop-loss are per app session. Keep Dmatch open while the bot is active; closing the app ends its live trading connection.</p>
  </section>;
}
