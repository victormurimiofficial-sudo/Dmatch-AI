import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { Activity, ArrowUpRight, Bot, ChevronDown, CircleHelp, Eye, EyeOff, Hash, LayoutDashboard, LockKeyhole, LogOut, Menu, Moon, Search, Sun, Upload, Users, X, Zap } from "lucide-react";
import { DerivFeed, FALLBACK_MARKETS } from "./lib/deriv";
import { DerivCandleFeed, type Candle } from "./lib/candles";
import { analyseDigits, evaluateMatches, settleOnNextTick } from "./lib/scanner";
import StrategyAI from "./StrategyAI";
import BotRunner from "./BotRunner";
import LiveCandleChart from "./components/LiveCandleChart";
import PublicLanding from "./PublicLanding";
import type { ConnectionState, Market, Signal, Tick } from "./types";

const fmt = (n: number, digits = 4) => Number.isFinite(n) ? n.toLocaleString(undefined, { maximumFractionDigits: digits }) : "—";
const time = (stamp: number) => new Date(stamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
const outcomeLabel = (status: Signal["status"]) => status === "OPEN" ? "PENDING" : "EXPIRED";

function Login({ onLocalAuth, onReplayIntro, onBackToLanding, initialMode }: { onLocalAuth: (username: string) => Promise<string | null>; onReplayIntro: () => void; onBackToLanding: () => void; initialMode: "signin"|"create" }) {
  const [mode,setMode]=useState<"signin"|"create">(initialMode);
  const [username,setUsername]=useState(""); const [password,setPassword]=useState("");
  const [visible,setVisible]=useState(false); const [error,setError]=useState(""); const [busy,setBusy]=useState(false);
  const submit=async(event:FormEvent)=>{event.preventDefault();setError("");setBusy(true);try{
    const accounts=JSON.parse(localStorage.getItem(ACCOUNT_KEY)??"[]") as LocalAccount[];
    const identity=username.trim();
    if(identity.length<3){setError("Enter your email or username.");return;}
    if(mode==="create"){
      if(password.length<8){setError("Use a password with at least 8 characters.");return;}
      if(accounts.some(account=>account.username.toLowerCase()===identity.toLowerCase())){setError("That email or username already has an account on this device. Sign in instead.");return;}
      const salt=crypto.getRandomValues(new Uint8Array(16));const hash=await passwordDigest(password,salt);
      accounts.push({username:identity,salt:encodeBytes(salt),hash:encodeBytes(hash)});
      localStorage.setItem(ACCOUNT_KEY,JSON.stringify(accounts));
      const sessionError=await onLocalAuth(identity);
      if(sessionError)setError(sessionError);
      return;
    }
    const local=accounts.find(account=>account.username.toLowerCase()===identity.toLowerCase());
    if(!local){setError("No account was found on this device. Create an account first.");return;}
    const candidate=await passwordDigest(password,decodeBytes(local.salt));const expected=decodeBytes(local.hash);
    let mismatch=candidate.length^expected.length;for(let i=0;i<Math.min(candidate.length,expected.length);i++)mismatch|=candidate[i]^expected[i];
    if(mismatch){setError("The email/username or password is incorrect.");return;}
    const sessionError=await onLocalAuth(local.username);if(sessionError)setError(sessionError);
  }catch{setError("Unable to complete this step. Please try again.");}finally{setBusy(false);}};
  return <main className="auth-shell"><div className="auth-visual"><div className="auth-grid"/><div className="auth-visual-copy"><div className="eyebrow"><span className="live-dot"/> MARKET INTELLIGENCE</div><h1>Read the market.<br/><em>See the pattern.</em></h1><p>One focused workspace for live synthetic indices, tick behaviour and transparent signal tracking.</p><div className="visual-stat"><span className="visual-stat-line"/><span>DERIV PUBLIC MARKET DATA</span></div></div><div className="visual-foot">DMATCH AI <span>BUILT FOR DISCIPLINED DECISIONS</span></div></div>
  <section className="auth-panel"><div className="brand"><img className="brand-image" src="/brand-mark.svg" alt="DMATCH AI logo"/><div><strong>DMATCH<span> AI</span></strong><small>MARKET INTELLIGENCE</small></div></div><div className="auth-form"><button className="auth-back" type="button" onClick={onBackToLanding}>← Back to home</button><div className="eyebrow">{mode==="create"?"CREATE YOUR ACCOUNT":"WELCOME BACK"}</div><h2>{mode==="create"?"Create your account":"Sign in"}</h2><p className="muted">{mode==="create"?"Use an email or username and password.":"Sign in with the account saved on this device."}</p><div className="auth-tabs"><button type="button" className={mode==="signin"?"active":""} onClick={()=>{setMode("signin");setError("");}}>Sign in</button><button type="button" className={mode==="create"?"active":""} onClick={()=>{setMode("create");setError("");}}>Create account</button></div><form onSubmit={submit}><label>Email / username</label><input value={username} onChange={e=>setUsername(e.target.value)} placeholder="Enter email or username" autoComplete="username" minLength={3} required/><label>Password</label><div className="password-wrap"><input type={visible?"text":"password"} value={password} onChange={e=>setPassword(e.target.value)} placeholder={mode==="create"?"Create a password (8+ characters)":"Enter password"} autoComplete={mode==="create"?"new-password":"current-password"} required/><button type="button" className="show-password" onClick={()=>setVisible(!visible)} aria-label="Toggle password visibility">{visible?<EyeOff size={17}/>:<Eye size={17}/>}</button></div>{error&&<div className="login-error" role="alert">{error}</div>}<button className="primary-btn auth-submit" type="submit" disabled={busy}>{busy?(mode==="create"?"Creating account…":"Signing in…"):(mode==="create"?"Create account":"Continue")} {!busy&&<ArrowUpRight size={17}/>}</button></form><div className="auth-notice"><LockKeyhole size={15}/><span>After signing in, the next screen asks for your private workspace access code. Accounts are saved on this device.</span></div><button type="button" className="replay-intro" onClick={onReplayIntro}>Replay the DMATCH introduction</button></div><div className="auth-bottom">© 2026 DMATCH AI <span>MARKET INTELLIGENCE</span></div></section></main>;
}
type LocalAccount = { username: string; salt: string; hash: string };
const ACCOUNT_KEY = "dmatch-account-v1";
const encodeBytes = (bytes: Uint8Array) => btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(""));
const decodeBytes = (value: string) => Uint8Array.from(atob(value), (char) => char.charCodeAt(0));
async function passwordDigest(password: string, salt: Uint8Array) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: 240000, hash: "SHA-256" }, key, 256));
}
function WelcomeFlow({ onComplete }: { onComplete: () => void }) {
  const [index, setIndex] = useState(0);
  const touchStart = useRef<number | null>(null);
  const slides = [
    { title:"See the market",accent:"more clearly.",body:"Live insight for Deriv synthetic markets.",visual:"MARKET OVERVIEW",asset:"Volatility 100",quote:"LIVE PRICE ACTION",target:1 },
    { title:"13 markets.",accent:"One view.",body:"Follow the Volatility indices in one live watchlist.",visual:"MARKET UNIVERSE",asset:"13 instruments",quote:"LIVE WATCHLIST",target:3 },
    { title:"Read the moves.",accent:"Study patterns.",body:"Rank digit frequency and compare recent next-digit transitions.",visual:"DIGIT BEHAVIOUR",asset:"1,000 historical ticks",quote:"1,000 / 100 TICK MODEL",target:7 },
    { title:"Signals with",accent:"an honest history.",body:"Review scanner observations without treating them as executed trades or outcomes.",visual:"OBSERVATION",asset:"9  →  1",quote:"NO TRADE RESULT",target:1 },
    { title:"Your market.",accent:"Your view.",body:"Create an account and enter your private workspace.",visual:"DMATCH BOT",asset:"DIGIT MATCHES",quote:"OBSERVATION ONLY",target:9 },
  ];
  const slide = slides[index];
  const next = () => index === slides.length - 1 ? onComplete() : setIndex((value) => Math.min(slides.length - 1, value + 1));
  const previous = () => setIndex((value) => Math.max(0, value - 1));
  return <main className="welcome-fullscreen" onTouchStart={(event) => { touchStart.current = event.changedTouches[0]?.clientX ?? null; }} onTouchEnd={(event) => { if (touchStart.current === null) return; const delta = (event.changedTouches[0]?.clientX ?? touchStart.current) - touchStart.current; if (Math.abs(delta) > 55) delta < 0 ? next() : previous(); touchStart.current = null; }}>
    <div className={`welcome-artwork welcome-artwork-${index}`} aria-hidden="true">
      <div className="welcome-art-panel">
        <div className="welcome-art-top"><span><i/> DMATCH AI</span><small>MARKET INTELLIGENCE</small></div>
        <div className="welcome-art-hero"><div><small>{slide.visual}</small><strong>{slide.asset}</strong><span>{slide.quote}</span></div><b className="welcome-art-live"><i/> LIVE</b></div>
        <div className="welcome-art-chart">
          <div className="welcome-art-chart-head"><span>MARKET MOMENTUM</span><small>LIVE TICK SERIES</small></div>
          <svg viewBox="0 0 440 116" preserveAspectRatio="none"><defs><linearGradient id="welcomeChartFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#56d6a2" stopOpacity=".28"/><stop offset="100%" stopColor="#56d6a2" stopOpacity="0"/></linearGradient></defs><path d="M0 84 C20 80 22 45 48 55 S79 91 101 67 S132 18 155 42 S187 90 210 61 S244 35 265 51 S295 96 321 56 S354 21 374 39 S411 74 440 17 L440 116 L0 116Z" fill="url(#welcomeChartFill)"/><path d="M0 84 C20 80 22 45 48 55 S79 91 101 67 S132 18 155 42 S187 90 210 61 S244 35 265 51 S295 96 321 56 S354 21 374 39 S411 74 440 17" fill="none" stroke="#56d6a2" strokeWidth="2.5" strokeLinecap="round"/></svg>
        </div>
        <div className="welcome-art-digit-row">{Array.from({length:10},(_,digit)=><span key={digit} className={digit===slide.target?"selected":""}>{digit}</span>)}</div>
        <div className="welcome-art-footer"><div><small>ENTRY WINDOW</small><b>1,000 TICKS</b></div><div><small>RULE</small><b>REPEATED FLOW</b></div><div className="welcome-art-signal"><small>MODEL OUTPUT</small><b>{slide.target} MATCH</b></div></div>
      </div>
      <div className="welcome-art-glow"/>
    </div>
    <header className="welcome-minimal-header"><div className="welcome-brand"><img src="/brand-mark.svg" alt=""/><span><b>DMATCH<span> AI</span></b></span></div><button className="welcome-skip" onClick={onComplete}>Skip</button></header>
    <section className="welcome-minimal-copy" key={index}>
      <div className="welcome-minimal-count">0{index+1} <span>/ 05</span></div>
      <h1>{slide.title}<br/><em>{slide.accent}</em></h1>
      <p>{slide.body}</p>
      <div className="welcome-minimal-actions"><button className="welcome-back" onClick={previous} disabled={index===0}>Back</button><button className="welcome-next" onClick={next}>{index===slides.length-1?"Get started":"Continue"} <ArrowUpRight size={16}/></button></div>
    </section>
    <footer className="welcome-minimal-footer"><div className="welcome-progress">{slides.map((_,i)=><button key={i} aria-label={`Go to slide ${i+1}`} className={i===index?"active":i<index?"complete":""} onClick={()=>setIndex(i)}><span/></button>)}</div><span>DMATCH AI · MARKET INTELLIGENCE</span></footer>
  </main>;
}
function AccessGate({ onUnlock }: { onUnlock: () => void }) {
  const [code,setCode]=useState(""); const [error,setError]=useState(""); const [busy,setBusy]=useState(false);
  const submit=async(event:FormEvent)=>{event.preventDefault();setBusy(true);setError("");try{const response=await fetch("/api/access",{method:"POST",headers:{"Content-Type":"application/json"},credentials:"same-origin",body:JSON.stringify({code})});const data=await response.json();if(!response.ok){setError(data.error??"That access key could not be verified.");}else{onUnlock();}}catch{setError("Could not reach the access service. Try again.");}finally{setBusy(false);}};
  return <main className="access-shell"><div className="access-card"><div className="access-brand"><img src="/brand-mark.svg" alt="DMATCH AI"/><div><b>DMATCH<span> AI</span></b><small>PRIVATE WORKSPACE</small></div></div><div className="access-icon"><LockKeyhole size={24}/></div><div className="eyebrow">FINAL ACCESS STEP</div><h1>Your access key.</h1><p>Enter the private key provided by the DMATCH workspace owner to continue to your market dashboard.</p><form onSubmit={submit}><label htmlFor="workspace-code">ACCESS KEY</label><input id="workspace-code" value={code} onChange={event=>setCode(event.target.value.replace(/\D/g,"").slice(0,4))} inputMode="numeric" autoComplete="off" maxLength={4} placeholder="Enter 4-digit key" required/><button className="primary-btn" disabled={busy||code.length!==4}>{busy?"Verifying key…":"Unlock workspace"} <ArrowUpRight size={17}/></button>{error&&<div className="login-error" role="alert">{error}</div>}</form><div className="access-foot"><span><span className="live-dot"/> WORKSPACE ACCESS</span><span>DMATCH AI · 2026</span></div></div></main>;
}

export default function App() {
  const [loggedIn,setLoggedIn]=useState(false); const [accessGranted,setAccessGranted]=useState(false); const [authChecking,setAuthChecking]=useState(true);
  const [authMode,setAuthMode]=useState<"signin"|"create"|null>(null); const [introRequested,setIntroRequested]=useState(false);
  const [dark,setDark]=useState(()=>localStorage.getItem("dmatch-wallet-theme")!=="light");
  const [connection,setConnection]=useState<ConnectionState>("disconnected");
  const [markets,setMarkets]=useState<Market[]>(FALLBACK_MARKETS);
  const [selected,setSelected]=useState("R_100");
  const [ticks,setTicks]=useState<Record<string,Tick[]>>({});
  const [candles,setCandles]=useState<Record<string,Candle[]>>({});
  const [signals,setSignals]=useState<Signal[]>(()=>{try{const saved=JSON.parse(localStorage.getItem("dmatch-signals-v2")??"[]");return Array.isArray(saved)?saved.slice(0,80).map((s:Signal)=>({...s,status:s.status==="OPEN"?"OPEN":"EXPIRED"})):[];}catch{return [];}});
  const [scanning,setScanning]=useState(false); const [botInfo,setBotInfo]=useState<{name:string;symbol:string;loadedAt:number}|null>(null); const [botError,setBotError]=useState("");
  const [query,setQuery]=useState("");
  const [signalFilter,setSignalFilter]=useState("ALL");
  const [navigationOpen,setNavigationOpen]=useState(false);
  const [helpOpen,setHelpOpen]=useState(false);
  const [page,setPage]=useState<"scanner"|"markets"|"history"|"strategy"|"bot">("scanner");
  const [pendingEntrySignal,setPendingEntrySignal]=useState<Signal|null>(null);
  const feedRef=useRef<DerivFeed|null>(null); const candleFeedRef=useRef<DerivCandleFeed|null>(null); const tickRef=useRef<Record<string,Tick[]>>({}); const selectedSymbolRef=useRef(selected); const navTriggerRef=useRef<HTMLButtonElement|null>(null);
  const watchSymbols=useMemo(()=>[selected,...markets.map(m=>m.symbol).filter(s=>s!==selected)].slice(0,13),[markets,selected]);
  const signalKeys=useRef(new Set(signals.map(s=>s.id))); const scanningRef=useRef(scanning); const lastSignalPatternRef=useRef<Record<string,string>>({}); const openSignalSymbolsRef=useRef(new Set<string>());
  useEffect(()=>{document.documentElement.dataset.theme=dark?"dark":"light";document.querySelector('meta[name="theme-color"]')?.setAttribute("content",dark?"#0b0d10":"#f4f5f7");localStorage.setItem("dmatch-wallet-theme",dark?"dark":"light");},[dark]);
  useEffect(()=>{let alive=true;fetch("/api/session",{credentials:"same-origin"}).then(async r=>({ok:r.ok,data:await r.json()})).then(({ok,data})=>{if(alive&&ok&&data.authenticated){setLoggedIn(true);setAccessGranted(Boolean(data.accessGranted));}}).catch(()=>{}).finally(()=>{if(alive)setAuthChecking(false);});return()=>{alive=false;};},[]);
  useEffect(()=>{if(!navigationOpen)return;const closeOnEscape=(event:KeyboardEvent)=>{if(event.key==="Escape"){setNavigationOpen(false);navTriggerRef.current?.focus();}};window.addEventListener("keydown",closeOnEscape);document.querySelector<HTMLButtonElement>("#workspace-navigation .nav-link")?.focus();return()=>window.removeEventListener("keydown",closeOnEscape);},[navigationOpen]);
  useEffect(()=>{scanningRef.current=scanning;},[scanning]);
  useEffect(()=>{selectedSymbolRef.current=selected;},[selected]);
  useEffect(()=>{
    if(!loggedIn||!accessGranted)return;
    const resumeFeed=()=>{if(document.visibilityState==="visible")feedRef.current?.resume();};
    document.addEventListener("visibilitychange",resumeFeed);
    window.addEventListener("pageshow",resumeFeed);
    return()=>{document.removeEventListener("visibilitychange",resumeFeed);window.removeEventListener("pageshow",resumeFeed);};
  },[loggedIn,accessGranted]);
  useEffect(()=>{try{localStorage.setItem("dmatch-signals-v1",JSON.stringify(signals.slice(0,80)));}catch{}}
  ,[signals]);
  useEffect(()=>{openSignalSymbolsRef.current=new Set(signals.filter(s=>s.status==="OPEN").map(s=>s.symbol));},[signals]);
  useEffect(()=>{
    if(!loggedIn||!accessGranted)return;
    const feed=new DerivFeed({onState:setConnection,onMarkets:setMarkets,onHistoryComplete:()=>setTicks({...tickRef.current}),onTick:(symbol,tick)=>{
      if(!Number.isFinite(tick.quote)||!Number.isFinite(tick.epoch))return;
      const allTicks=[...(tickRef.current[symbol]??[]),tick].sort((a,b)=>a.epoch-b.epoch);const history=allTicks.filter(t=>t.historical).slice(-1001);const live=allTicks.filter(t=>!t.historical).slice(-1000);const next=[...history,...live].sort((a,b)=>a.epoch-b.epoch);tickRef.current={...tickRef.current,[symbol]:next};
      if(tick.historical)return;
      setTicks({...tickRef.current});
      const candidate=scanningRef.current&&symbol===selectedSymbolRef.current?evaluateMatches(symbol,next):null;
      if(!candidate)lastSignalPatternRef.current[symbol]="";
      const previousPattern=lastSignalPatternRef.current[symbol];
      if(candidate&&candidate.patternKey!==previousPattern&&!signalKeys.current.has(candidate.id)&&!openSignalSymbolsRef.current.has(symbol)){
        signalKeys.current.add(candidate.id);
        lastSignalPatternRef.current[symbol]=candidate.patternKey??candidate.id;
        openSignalSymbolsRef.current.add(symbol);
        setSignals(old=>[candidate,...old].slice(0,80));
        // Keep the execution snapshot separate from the observation-history status.
        // The observation may expire on the next tick, but the bot must still have
        // the fresh entry signal while the Deriv proposal is being requested.
        setPendingEntrySignal(candidate);
      }
      setSignals(old=>{let changed=false;const updated=old.map(s=>{if(s.symbol!==symbol||s.status!=="OPEN"||s.id===candidate?.id)return s;const settledSignal=settleOnNextTick(s,symbol,tick);if(settledSignal===s)return s;changed=true;return settledSignal;});return changed?updated:old;});
    }});
    feedRef.current=feed;feed.connect();return()=>{feed.disconnect();feedRef.current=null;};
  },[loggedIn,accessGranted]);
  useEffect(()=>{if(!loggedIn||!accessGranted||connection!=="connected")return;feedRef.current?.setSubscriptions(watchSymbols);},[loggedIn,accessGranted,connection,watchSymbols]);
  useEffect(()=>{if(!loggedIn||!accessGranted)return;const feed=new DerivCandleFeed((symbol,updates)=>{setCandles(old=>{const map=new Map((old[symbol]??[]).map(c=>[c.epoch,c]));updates.forEach(c=>map.set(c.epoch,c));return {...old,[symbol]:[...map.values()].sort((a,b)=>a.epoch-b.epoch).slice(-240)};});},()=>{});candleFeedRef.current=feed;feed.connect(selected);return()=>{feed.disconnect();candleFeedRef.current=null;};},[loggedIn,accessGranted]);
  useEffect(()=>{candleFeedRef.current?.setSymbol(selected);},[selected]);
  const handleBotUpload=async(event:ChangeEvent<HTMLInputElement>)=>{
    const file=event.target.files?.[0]; if(!file)return;
    setBotError(""); setBotInfo(null);
    if(!file.name.toLowerCase().endsWith(".xml")){setBotError("Choose a Deriv DBot .xml file.");event.target.value="";return;}
    try{
      const source=await file.text();
      const xml=new DOMParser().parseFromString(source,"application/xml");
      if(xml.querySelector("parsererror"))throw new Error("This XML file could not be read.");
      const field=(name:string)=>Array.from(xml.querySelectorAll("field")).find(node=>node.getAttribute("name")===name)?.textContent?.trim()??"";
      const category=field("TRADETYPECAT_LIST").toLowerCase();
      const tradeType=field("TRADETYPE_LIST").toLowerCase();
      const contract=field("TYPE_LIST").toUpperCase();
      const symbol=field("SYMBOL_LIST");
      if(category!=="digits"||tradeType!=="matchesdiffers"||contract!=="DIGITMATCH")throw new Error("This bot is not configured for Digit Matches. Upload a DBot XML set to Digits → Matches.");
      if(!symbol)throw new Error("The XML does not specify a Deriv market symbol.");
      setBotInfo({name:file.name,symbol,loadedAt:Date.now()});
      if(markets.some(m=>m.symbol===symbol))setSelected(symbol);
    }catch(error){setBotError(error instanceof Error?error.message:"Unable to validate this DBot XML.");}
    event.target.value="";
  };
  const selectedMarket=markets.find(m=>m.symbol===selected)??markets[0];const selectedTicks=ticks[selected]??[];const liveAnalysis=useMemo(()=>analyseDigits(selectedTicks),[selectedTicks]);
  const qualifiedCandidates=useMemo(()=>{
    if(!scanning||connection!=="connected")return [] as Signal[];
    return markets.flatMap(market=>{
      const series=ticks[market.symbol]??[];
      if(!series.length||series.at(-1)?.historical)return [];
      const candidate=evaluateMatches(market.symbol,series);
      return candidate?[candidate]:[];
    }).sort((a,b)=>b.confidence-a.confidence||b.createdAt-a.createdAt||a.symbol.localeCompare(b.symbol));
  },[markets,ticks,scanning,connection]);
  const current=selectedTicks.at(-1)?.quote;
  const previousQuote=selectedTicks.at(-2)?.quote;const changeUp=current!==undefined&&previousQuote!==undefined?current>=previousQuote:true;
  const filteredMarkets=useMemo(()=>markets.filter(m=>(m.display_name+m.symbol).toLowerCase().includes(query.toLowerCase())),[markets,query]);
  const visibleSignals=useMemo(()=>signals.filter(s=>signalFilter==="ALL"||s.status===signalFilter),[signals,signalFilter]);
  if(authChecking)return <main className="auth-loading"><img className="brand-image" src="/brand-mark.svg" alt="DMATCH AI logo"/><span>Checking secure session…</span></main>;
  if(introRequested)return <WelcomeFlow onComplete={()=>{localStorage.setItem("dmatch-intro-v2","complete");setIntroRequested(false);}}/>;
  if(!loggedIn&&!authMode)return <PublicLanding onLogin={()=>setAuthMode("signin")} onSignUp={()=>setAuthMode("create")}/>;
  if(!loggedIn)return <Login initialMode={authMode??"signin"} onBackToLanding={()=>setAuthMode(null)} onLocalAuth={async(username)=>{try{const response=await fetch("/api/device-session",{method:"POST",headers:{"Content-Type":"application/json"},credentials:"same-origin",body:JSON.stringify({username})});const data=await response.json().catch(()=>({}));if(!response.ok)return data.error??`Account session unavailable (HTTP ${response.status}). Check the server session configuration.`;setAuthMode(null);setLoggedIn(true);return null;}catch{return "The account session endpoint could not be reached. Please check the deployment and try again.";}}} onReplayIntro={()=>{setAuthMode(null);setIntroRequested(true);}}/>;
  if(!accessGranted)return <AccessGate onUnlock={()=>setAccessGranted(true)}/>;
  const closeNavigation=()=>{setNavigationOpen(false);navTriggerRef.current?.focus();};
  return <div className="app-shell dmatch-workspace"><aside id="workspace-navigation" className={`sidebar ${navigationOpen?"sidebar-open":""}`} aria-label="Workspace navigation">
    <div className="brand side-brand"><img className="brand-image" src="/brand-mark.svg" alt="DMATCH AI logo"/><div><strong>DMATCH<span> AI</span></strong><small>MARKET INTELLIGENCE</small></div><button type="button" className="mobile-close icon-btn" onClick={closeNavigation} aria-label="Close navigation"><X size={18}/></button></div>
    <div className="side-label">WORKSPACE</div>
    <button className={`nav-link ${page==="scanner"?"active":""}`} aria-current={page==="scanner"?"page":undefined} title="Scanner" aria-label="Scanner" onClick={()=>{setPage("scanner");closeNavigation();}}><LayoutDashboard size={17}/> Scanner</button>
    <button className={`nav-link ${page==="markets"?"active":""}`} aria-current={page==="markets"?"page":undefined} title="Markets and chart" aria-label="Markets and chart" onClick={()=>{setPage("markets");closeNavigation();}}><Activity size={17}/> Markets &amp; chart</button>
    <button className={`nav-link ${page==="history"?"active":""}`} aria-current={page==="history"?"page":undefined} title="Observation history" aria-label="Observation history" onClick={()=>{setPage("history");closeNavigation();}}><Zap size={17}/> Observation history</button>
    <button className={`nav-link ${page==="strategy"?"active":""}`} aria-current={page==="strategy"?"page":undefined} title="Strategy AI" aria-label="Strategy AI" onClick={()=>{setPage("strategy");closeNavigation();}}><Upload size={17}/> DBot XML Studio</button>
    <button className={`nav-link ${page==="bot"?"active":""}`} aria-current={page==="bot"?"page":undefined} title="Digit Match Bot" aria-label="Digit Match Bot" onClick={()=>{setPage("bot");closeNavigation();}}><Bot size={17}/> Digit Match Bot</button>
    <div className="side-label side-label-spaced desktop-tool-label">TRADING TOOLS</div>
    <button className="nav-link desktop-tool" title="Analysis tool" onClick={()=>{setPage("scanner");closeNavigation();}}><Activity size={17}/> Analysis tool</button>
    <a className="nav-link nav-external desktop-tool" href="https://deriv.com/copy-trading" target="_blank" rel="noreferrer" onClick={closeNavigation}><Users size={17}/> Copy trading <ArrowUpRight size={13}/></a>
    <a className="nav-link nav-external desktop-tool" href="https://www.tradingview.com/chart/" target="_blank" rel="noreferrer" onClick={closeNavigation}><Activity size={17}/> TradingView <ArrowUpRight size={13}/></a>
    <a className="nav-link nav-external desktop-tool" href="https://app.deriv.com/bot" target="_blank" rel="noreferrer" onClick={closeNavigation}><Bot size={17}/> Deriv DBot <ArrowUpRight size={13}/></a>
    <div className="sidebar-bottom">
      <button className="nav-link" title={dark?"Switch to light appearance":"Switch to dark appearance"} aria-label={dark?"Switch to light appearance":"Switch to dark appearance"} onClick={()=>setDark(!dark)}>{dark?<Sun size={17}/>:<Moon size={17}/>} {dark?"Light appearance":"Dark appearance"}</button>
      <button className="nav-link logout" title="Sign out" aria-label="Sign out" onClick={async()=>{await fetch("/api/logout",{method:"POST",credentials:"same-origin"}).catch(()=>{});setLoggedIn(false);setAccessGranted(false);setAuthMode(null);}}><LogOut size={17}/> Sign out</button>
    </div>
  </aside>
  {navigationOpen&&<button type="button" className="scrim" onClick={closeNavigation} aria-label="Close navigation"/>}
  <main className="main-area"><header className="topbar"><div className="topbar-left"><button ref={navTriggerRef} type="button" className="icon-btn mobile-menu-btn" onClick={()=>setNavigationOpen(true)} aria-label="Open navigation" aria-controls="workspace-navigation" aria-expanded={navigationOpen} title="Open navigation"><Menu size={19}/></button><div className="crumb">DMATCH AI <span>/</span> <b>{page==="scanner"?"Matches scanner":page==="markets"?"Markets & chart":page==="history"?"Observation history":page==="bot"?"Digit Match Bot":"Strategy AI"}</b></div></div><div className="topbar-right"><button className="icon-btn" title="Help" aria-expanded={helpOpen} onClick={()=>setHelpOpen(!helpOpen)}><CircleHelp size={18}/></button><button className="icon-btn" title={dark?"Switch to light mode":"Switch to dark mode"} onClick={()=>setDark(!dark)}>{dark?<Sun size={17}/>:<Moon size={17}/>}</button><div className="avatar">DM</div></div></header>
  {helpOpen&&<aside className="help-panel"><div className="help-panel-head"><b>DMATCH scanner guide</b><button className="icon-btn" onClick={()=>setHelpOpen(false)} aria-label="Close help"><X size={15}/></button></div><p><b>Start Matches scan</b> reads the latest 10 live digits and looks for a repeated transition from the current digit to the same next digit.</p><p><b>Quick entry</b> requires at least two matching historical transitions in that 10-tick sample, a minimum 2/3 observed hit rate, and confirmation from the most recent occurrence. This is a small-sample screening rule, not a win probability.</p><p><b>Trade execution</b> is separate: connect your Deriv account in Digit Match Bot and explicitly enable automatic entry, or use the manual execute button.</p></aside>}
  <div className={`content dmatch-content page-${page}`}>
    {page==="strategy"&&<StrategyAI/>}
    <BotRunner signal={pendingEntrySignal} visible={page==="bot"}/>
    {page==="scanner"&&<>
    <section className="dmatch-heading"><div><div className="eyebrow">DERIV SYNTHETIC INTELLIGENCE</div><h1>Matches scanner</h1><p>Find and measure last-digit patterns across the Volatility markets.</p></div><div className="dmatch-feed-state"><span className={connection==="connected"?"live-dot":"idle-dot"}/>{connection==="connected"?"Market data live":connection==="connecting"?"Connecting to market data":connection==="error"?"Market feed error":"Reconnecting"}</div></section>
    <section className={`dmatch-scan-command panel ${scanning?"is-scanning":""}`}>
      <div className="dmatch-command-main"><div className="dmatch-command-kicker"><span className={scanning?"live-dot":"command-dot"}/>{scanning?"SCANNER RUNNING":"SCANNER READY"}<span className="command-separator"/>13 VOLATILITY MARKETS</div><h2>{scanning?"Analysing live market behaviour":"Find your next Matches setup."}</h2><p>{scanning?"The engine ranks all ten digits across 1,000 ticks, compares the latest 100, and waits for a qualified live trigger digit.":"Start the scanner to rank digit frequency, compare momentum and qualify next-tick Matches transitions."}</p>
        <div className="dmatch-command-foot"><span><b>{signals.length}</b> recorded observations</span><span><b>{signals.filter(s=>s.status==="OPEN").length}</b> pending observations</span><span><b>{signals.filter(s=>s.status==="EXPIRED").length}</b> expired without outcome</span></div><div className="dmatch-live-digit"><span>LIVE LAST DIGIT</span><b>{selectedTicks.at(-1)?.digit??"—"}</b><small>{current===undefined?"Waiting for quote":fmt(current,5)}</small></div>
      </div>
      <div className="dmatch-command-actions"><button className="dmatch-start-button" onClick={()=>setScanning(value=>!value)}><span className="start-icon">{scanning?<Activity size={19}/>:<Zap size={19}/>}</span>{scanning?"Pause scanner":"Start Matches scan"}<ArrowUpRight size={18}/></button>
        <label className="dmatch-market-label" htmlFor="scan-market">FOCUS MARKET</label><div className="select-wrap dmatch-market-select"><select id="scan-market" value={selected} onChange={e=>setSelected(e.target.value)}>{markets.map(m=><option key={m.symbol} value={m.symbol}>{m.display_name}</option>)}</select><ChevronDown size={15}/></div>
      </div>
    </section>
        <section className="dmatch-ranked-signals panel" aria-label="Qualified live signal candidates" aria-live="polite">
      <div className="dmatch-ranked-heading"><div><div className="eyebrow">BEST QUALIFIED PATTERN</div><h2>Live market ranking</h2><p>Qualified live observations only · strength ranks patterns, it is not a win probability.</p></div><span className={`dmatch-scan-state ${scanning?"active":""}`}>{scanning?`${qualifiedCandidates.length} QUALIFIED`:"SCAN PAUSED"}</span></div>
      {qualifiedCandidates.length? <>
        {(()=>{const best=qualifiedCandidates[0];return <article className="dmatch-best-card"><div className="dmatch-best-label"><span>STRONGEST QUALIFIED · #1</span><small>{time(best.createdAt)}</small></div><div className="dmatch-ranked-card-main"><div className="dmatch-ranked-digit"><span>MATCH DIGIT</span><strong>{best.digit}</strong></div><div className="dmatch-ranked-market"><span>{best.symbol} · DIGIT MATCHES</span><h3>{markets.find(market=>market.symbol===best.symbol)?.display_name??best.symbol}</h3><p>{best.reason}</p></div><div className="dmatch-ranked-strength"><span>SCREENING SCORE</span><strong>{best.confidence}<small>/100</small></strong><em>Not a probability</em></div></div><div className="dmatch-ranked-foot"><span>{fmt(best.reference,5)} <small>observed quote</small></span><span>{best.sampleSize??"—"} <small>baseline ticks</small></span><span>{best.recentTransitionSamples??"—"} <small>recent contexts</small></span></div></article>;})()}
        {qualifiedCandidates.length>1&&<div className="dmatch-other-candidates"><div className="eyebrow">OTHER QUALIFIED MARKETS <span>· {qualifiedCandidates.length-1}</span></div><div className="dmatch-candidate-grid">{qualifiedCandidates.slice(1).map((candidate,index)=><article className="dmatch-candidate-card" key={candidate.id}><div className="dmatch-candidate-top"><span>#{index+2} · {candidate.symbol}</span><small>{time(candidate.createdAt)}</small></div><h3>{markets.find(market=>market.symbol===candidate.symbol)?.display_name??candidate.symbol}</h3><div className="dmatch-candidate-bottom"><div><span>MATCH DIGIT</span><b>{candidate.digit}</b></div><div><span>SCREENING SCORE</span><b>{candidate.confidence}<small>/100</small></b></div></div><p>{candidate.recentTransitionSamples??"—"} recent contexts · score is not a probability</p></article>)}</div></div>}
      </>:<div className="dmatch-ranked-empty"><div className="dmatch-empty-mark"><Activity size={20}/></div><div><b>{!scanning?"Start the scanner to rank live patterns":connection!=="connected"?"Waiting for live market data":"No qualified pattern right now"}</b><p>{!scanning?"When active, the scanner compares qualified observations across the available Volatility markets.":connection!=="connected"?"No candidate is shown until the market feed is connected.":"No market currently meets the model’s sample and shift rules. The display stays empty rather than inventing a signal."}</p></div></div>}
    </section>
    <section className="dmatch-live-analysis panel" aria-label="Live digit analysis">
      <div className="dmatch-analysis-head"><div><div className="eyebrow">LIVE MODEL OBSERVATION</div><h2>Digit behaviour</h2><p>Adaptive transition model · 1,000-tick baseline · latest 100-tick regime · rolling historical validation</p></div><span className="dmatch-analysis-window">{selectedTicks.length>=1000?"MODEL READY · 1,000 TICKS":`BUILDING MODEL · ${selectedTicks.length}/1,000`}</span></div>
      {liveAnalysis ? (
        <>
          <div className="dmatch-analysis-prediction dmatch-digit-rank-summary">
            <span>1,000-TICK DIGIT RANKING · NOT A LIVE PREDICTION</span>
            <strong><i>TOP</i> {liveAnalysis.topDigit} <i>2ND</i> {liveAnalysis.secondDigit} <i>LEAST</i> {liveAnalysis.leastDigit}</strong>
            <small>Current digit {liveAnalysis.currentDigit} ranks #{liveAnalysis.currentDigitRank} · {liveAnalysis.currentDigitFrequency}% baseline · {liveAnalysis.currentDigitRecentFrequency}% latest 100</small>
          </div>
          <div className="dmatch-analysis-metrics">
            <div><span>BASELINE WINDOW</span><b>{liveAnalysis.sampleSize.toLocaleString()} ticks</b></div>
            <div><span>RECENT WINDOW</span><b>{liveAnalysis.recentSampleSize} ticks</b></div>
            <div><span>MODEL WALK-FORWARD HIT RATE</span><b>{liveAnalysis.walkForwardAccuracy===null?"Building":`${liveAnalysis.walkForwardAccuracy}%`}</b></div>
            <div><span>FREQUENCY-ONLY BASELINE</span><b>{liveAnalysis.baselineAccuracy===null?"Building":`${liveAnalysis.baselineAccuracy}%`}</b></div>
          </div>
          <div className="dmatch-transition-watch">
            <div className="dmatch-digit-grid-label"><span>WHEN {liveAnalysis.currentDigit} APPEARS · NEXT-DIGIT HISTORY</span><small>Recent vs 1,000-tick baseline</small></div>
            <div className="dmatch-transition-watch-grid">
              {liveAnalysis.transitionCandidates.map((item,index)=>(
                <div className="dmatch-transition-watch-item" key={item.digit}>
                  <span>#{index+1} NEXT DIGIT</span><b>{liveAnalysis.currentDigit} <i>→</i> {item.digit}</b>
                  <strong>{item.recentRate}% <small>recent</small></strong>
                  <small>{item.baselineRate}% baseline · {item.recentHits}/{item.recentSamples} recent · {item.baselineSamples} total contexts</small>
                  <em>{item.change>=0?"+":""}{item.change} percentage points · {item.lift===null?"—":`${item.lift}×`}</em>
                </div>
              ))}
            </div>
          </div>
          <p className="dmatch-model-note">The scanner only creates an entry candidate when the live last digit is a qualified trigger digit and its next-digit transition clears the historical sample and shift checks. Historical movement cannot guarantee the next tick.</p>
          <div className="dmatch-digit-grid-label"><span>ALL TEN DIGITS · BASELINE VS LATEST 100</span><small>Baseline bar / recent bar</small></div>
          <div className="dmatch-digit-frequency-grid">
            {liveAnalysis.digitStats.map(item => (
              <div key={item.digit} className={`dmatch-digit-frequency ${item.digit === liveAnalysis.topDigit ? "focused" : item.digit === liveAnalysis.secondDigit ? "runner-up" : item.digit === liveAnalysis.leastDigit ? "least" : ""}`}>
                <div className="dmatch-digit-frequency-top"><b>{item.digit}</b><strong>{item.recentFrequency}%</strong></div>
                <div className="dmatch-frequency-bars">
                  <i style={{width:`${Math.min(100,item.baselineFrequency*3)}%`}} />
                  <i style={{width:`${Math.min(100,item.recentFrequency*3)}%`}} />
                </div>
                <small><span>BASE {item.baselineFrequency}%</span><span>{item.frequencyLift ?? "—"}×</span></small>
                <em>TRANS {item.recentTransitionRate}%</em>
              </div>
            ))}
          </div>
        </>
      ) : (
        <div className="dmatch-analysis-building">
          <b>Collecting live tick context</b>
          <span>{Math.min(1000,selectedTicks.length).toLocaleString()} / 1,000 historical ticks available for {selected}</span>
          <div><i style={{width:`${Math.min(100,selectedTicks.length/1000)}%`}} /></div>
        </div>
      )}
    </section>

    </>}
    {page==="markets"&&<section className="dmatch-workspace-grid" id="markets">
      <article className="panel chart-panel dmatch-chart-panel"><div className="panel-header"><div><div className="eyebrow">LIVE PRICE ACTION</div><h2>{selectedMarket?.display_name??"Select a market"}</h2><div className="symbol-line">{selected} <span className="market-tag">SYNTHETIC</span></div></div><div className="dmatch-price-head"><span>LAST QUOTE</span><strong>{current===undefined?"—":fmt(current,5)}</strong><small>{selectedTicks.length?time(selectedTicks.at(-1)!.epoch*1000):"Waiting for market data"}</small></div></div>
        <div className="chart-wrap"><div className="chart-label">DERIV LIVE OHLC <span>1-MINUTE CANDLES · HISTORICAL + LIVE</span></div><LiveCandleChart candles={candles[selected]??[]} dark={dark}/><div className="chart-axis"><span>Earlier</span><span>Latest</span></div></div>
        <div className="dmatch-chart-bottom"><div className="dmatch-market-switch"><label htmlFor="chart-market">CHART MARKET</label><div className="select-wrap"><select id="chart-market" value={selected} onChange={e=>setSelected(e.target.value)}>{markets.map(m=><option key={m.symbol} value={m.symbol}>{m.display_name}</option>)}</select><ChevronDown size={15}/></div></div><div className="dmatch-price-direction"><span className={changeUp?"text-green":"text-red"}>{current===undefined?"Awaiting quote":changeUp?"Latest tick higher":"Latest tick lower"}</span></div></div>
      </article>
      <article className="panel market-list-panel dmatch-market-panel"><div className="panel-header compact"><div><div className="eyebrow">AVAILABLE INSTRUMENTS</div><h2>Volatility markets <span className="count-badge">{markets.length}</span></h2></div><button className="icon-btn" title="Focus market search" onClick={()=>document.querySelector<HTMLInputElement>(".market-search input")?.focus()}><Search size={17}/></button></div><div className="market-search"><Search size={15}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search markets..."/></div><div className="market-list">{filteredMarkets.map(m=>{const arr=ticks[m.symbol]??[];const last=arr.at(-1)?.quote;return <button key={m.symbol} className={`market-row ${selected===m.symbol?"selected":""}`} onClick={()=>setSelected(m.symbol)}><span className="market-icon"><Activity size={15}/></span><span className="market-name"><b>{m.display_name}</b><small>{m.symbol}</small></span><span className="market-quote"><b>{last===undefined?"—":fmt(last,3)}</b><small>{arr.length?"Latest quote":"Waiting for data"}</small></span></button>;})}</div></article>
    </section>
    }
    {page==="history"&&<section className="dmatch-bottom-grid">
      <article className="panel dmatch-history-panel" id="signals"><div className="panel-header compact"><div><div className="eyebrow">RECORDED OBSERVATIONS</div><h2>Observation history</h2></div><div className="signal-tools"><select value={signalFilter} onChange={e=>setSignalFilter(e.target.value)} aria-label="Filter signal history"><option value="ALL">All</option><option value="OPEN">Pending</option><option value="EXPIRED">Expired</option></select><span className="count-badge">{visibleSignals.length}</span></div></div>
        <div className="dmatch-history-summary"><div><span>OBSERVATIONS</span><b>{signals.length}</b></div><div><span>PENDING</span><b>{signals.filter(s=>s.status==="OPEN").length}</b></div><div><span>EXPIRED · NO OUTCOME</span><b>{signals.filter(s=>s.status==="EXPIRED").length}</b></div></div>
        {visibleSignals.length===0?<div className="empty-state"><div className="empty-icon"><Activity size={21}/></div><b>{signals.length===0?"No recorded setups yet":"No results in this filter"}</b><p>{signals.length===0?"Qualifying scanner observations will be recorded here; observations are not trades or outcomes.":"Choose another observation filter to view recorded setups."}</p></div>:<div className="signal-list">{visibleSignals.slice(0,12).map(s=><div className="signal-row" key={s.id}><div className="signal-direction matches"><Hash size={17}/></div><div className="signal-detail"><b>{s.symbol} <span>MATCHES {s.digit}</span></b><small>{s.reason} · {time(s.createdAt)}</small><small>Reference {fmt(s.reference,5)} · {s.status==="OPEN"?"Awaiting a later live tick":"Expired without an outcome"} · observation only</small></div><div className="signal-score"><b>{s.confidence}/100</b><small>model strength</small></div><span className={`outcome ${s.status.toLowerCase()}`}>{outcomeLabel(s.status)}</span></div>)}</div>}
      </article>
      <article className="panel dmatch-engine-panel"><div className="eyebrow">MODEL TRANSPARENCY</div><h2>How the Matches engine works</h2><p>DMATCH reads the 1,000 quote digits, ranks the highest, second-highest and least frequent digits, then compares the latest 100 ticks and next-digit transitions for the live trigger digit. Entry requires a measured recent-vs-baseline shift; it is not a guaranteed outcome.</p><div className="dmatch-engine-stats"><div><span>HISTORICAL OUTCOME REPLAY</span><b>Disabled</b></div><div><span>RECORDED OBSERVATIONS</span><b>{signals.length}</b></div><div><span>TRADE WIN RATE</span><b>Not measured</b></div></div><p className="dmatch-disclaimer">Observed ticks are not executed contracts. No observation hit rate, win, loss, or profitability metric is reported here.</p>
        <div className="dmatch-xml-tools"><div><b>Deriv DBot XML</b><small>Optional · validate a Digit Matches bot configuration</small></div><label className="bot-upload-btn" htmlFor="matches-xml"><Upload size={15}/>{botInfo?"Replace XML":"Load XML"}</label><input id="matches-xml" type="file" accept=".xml,text/xml,application/xml" onChange={handleBotUpload}/></div>{botInfo&&<div className="bot-file-name">{botInfo.name} · {botInfo.symbol}</div>}{botError&&<div className="bot-upload-error" role="alert">{botError}</div>}
      </article>
    </section>
    }
    <footer className="app-footer"><span>DMATCH AI <i>·</i> MARKET INTELLIGENCE</span><span>{signals.length} recorded observations</span></footer>
  </div></main>
  </div>;
}