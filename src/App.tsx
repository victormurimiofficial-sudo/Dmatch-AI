import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { Activity, ArrowUpRight, ChevronDown, CircleHelp, Command, Eye, EyeOff, Gauge, Hash, LayoutDashboard, LockKeyhole, LogOut, Menu, Moon, Radio, Search, Sun, TrendingDown, TrendingUp, Upload, X, Zap } from "lucide-react";
import { DerivFeed, FALLBACK_MARKETS } from "./lib/deriv";
import { evaluateMatches, replayHistorical } from "./lib/scanner";
import type { ConnectionState, Market, Signal, Tick } from "./types";

const fmt = (n: number, digits = 4) => Number.isFinite(n) ? n.toLocaleString(undefined, { maximumFractionDigits: digits }) : "—";
const time = (stamp: number) => new Date(stamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
function CandleChart({ ticks }: { ticks: Tick[] }) {
  const source = ticks.filter(t => Number.isFinite(t.epoch) && Number.isFinite(t.quote)).slice(-500);
  if (source.length < 5) return <div className="candle-empty">Waiting for live market ticks</div>;
  const grouped = new Map<number, { time:number; open:number; close:number; high:number; low:number }>();
  for (const tick of source) {
    const bucket = Math.floor(tick.epoch / 5);
    const candle = grouped.get(bucket);
    if (!candle) grouped.set(bucket,{time:bucket,open:tick.quote,close:tick.quote,high:tick.quote,low:tick.quote});
    else { candle.close=tick.quote; candle.high=Math.max(candle.high,tick.quote); candle.low=Math.min(candle.low,tick.quote); }
  }
  const candles = [...grouped.values()].slice(-60);
  if (candles.length < 2) return <div className="candle-empty">Building the first five-second candles</div>;
  const min=Math.min(...candles.map(c=>c.low)), max=Math.max(...candles.map(c=>c.high));
  const span=max-min||Math.max(Math.abs(max)*0.00001,0.00001);
  const y=(v:number)=>224-((v-min)/span)*194;
  const step=1000/candles.length, bodyWidth=Math.max(3,Math.min(12,step*.58));
  return <svg className="candle-chart" viewBox="0 0 1000 250" preserveAspectRatio="none" role="img" aria-label="Persistent five-second candlestick chart">
    {[0,1,2,3].map(i=><line key={i} x1="0" x2="1000" y1={30+i*64} y2={30+i*64} className="candle-gridline"/>)}
    {candles.map((c,i)=>{const x=(i+.5)*step,up=c.close>=c.open,top=y(Math.max(c.open,c.close)),bottom=y(Math.min(c.open,c.close));return <g key={c.time} className={up?"candle-up":"candle-down"}>
      <line x1={x} x2={x} y1={y(c.high)} y2={y(c.low)} className="candle-wick"/>
      <rect x={x-bodyWidth/2} y={top} width={bodyWidth} height={Math.max(2,bottom-top)} rx="1" className="candle-body"/>
    </g>;})}
  </svg>;
}
function Login({ onLocalAuth, onReplayIntro }: { onLocalAuth: (username: string) => Promise<string | null>; onReplayIntro: () => void }) {
  const [mode,setMode]=useState<"signin"|"create">("signin");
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
  <section className="auth-panel"><div className="brand"><img className="brand-image" src="/brand-mark.svg" alt="DMATCH AI logo"/><div><strong>DMATCH<span> AI</span></strong><small>MARKET INTELLIGENCE</small></div></div><div className="auth-form"><div className="eyebrow">{mode==="create"?"CREATE YOUR ACCOUNT":"WELCOME BACK"}</div><h2>{mode==="create"?"Create your account":"Sign in"}</h2><p className="muted">{mode==="create"?"Use an email or username and password.":"Sign in with the account saved on this device."}</p><div className="auth-tabs"><button type="button" className={mode==="signin"?"active":""} onClick={()=>{setMode("signin");setError("");}}>Sign in</button><button type="button" className={mode==="create"?"active":""} onClick={()=>{setMode("create");setError("");}}>Create account</button></div><form onSubmit={submit}><label>Email / username</label><input value={username} onChange={e=>setUsername(e.target.value)} placeholder="Enter email or username" autoComplete="username" minLength={3} required/><label>Password</label><div className="password-wrap"><input type={visible?"text":"password"} value={password} onChange={e=>setPassword(e.target.value)} placeholder={mode==="create"?"Create a password (8+ characters)":"Enter password"} autoComplete={mode==="create"?"new-password":"current-password"} required/><button type="button" className="show-password" onClick={()=>setVisible(!visible)} aria-label="Toggle password visibility">{visible?<EyeOff size={17}/>:<Eye size={17}/>}</button></div>{error&&<div className="login-error" role="alert">{error}</div>}<button className="primary-btn auth-submit" type="submit" disabled={busy}>{busy?(mode==="create"?"Creating account…":"Signing in…"):(mode==="create"?"Create account":"Continue")} {!busy&&<ArrowUpRight size={17}/>}</button></form><div className="auth-notice"><LockKeyhole size={15}/><span>After signing in, the next screen asks for your private workspace access code. Accounts are saved on this device.</span></div><button type="button" className="replay-intro" onClick={onReplayIntro}>Replay the DMATCH introduction</button></div><div className="auth-bottom">© 2026 DMATCH AI <span>MARKET INTELLIGENCE</span></div></section></main>;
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
    { title: "See the market", accent: "more clearly.", body: "Live insight for Deriv synthetic markets.", image: "https://images.unsplash.com/photo-1545921406-e8a234c30d85?auto=format&fit=crop&w=2000&q=88", alt: "A person using a phone in natural light" },
    { title: "13 markets.", accent: "One view.", body: "Follow the Volatility indices in one live watchlist.", image: "https://images.unsplash.com/photo-1759296682393-a5c3695080fa?auto=format&fit=crop&w=2000&q=88", alt: "A smartphone held in a modern workspace" },
    { title: "Read the moves.", accent: "Study patterns.", body: "Explore tick behaviour and recurring sequences.", image: "https://images.unsplash.com/photo-1748801584058-29faa47242ee?auto=format&fit=crop&w=2000&q=88", alt: "A phone held up in a bright modern setting" },
    { title: "Signals with", accent: "a clear history.", body: "Review each setup and its measured outcome.", image: "https://images.unsplash.com/photo-1701884691134-5eb2211ba6fe?auto=format&fit=crop&w=2000&q=88", alt: "A woman holding a smartphone" },
    { title: "Your market.", accent: "Your view.", body: "Create an account and enter your private workspace.", image: "https://images.unsplash.com/photo-1768244016593-8ca75b15bc92?auto=format&fit=crop&w=2000&q=88", alt: "A person holding a phone outdoors" },
  ];
  const slide = slides[index];
  const next = () => index === slides.length - 1 ? onComplete() : setIndex((value) => Math.min(slides.length - 1, value + 1));
  const previous = () => setIndex((value) => Math.max(0, value - 1));
  return <main className="welcome-fullscreen" onTouchStart={(event) => { touchStart.current = event.changedTouches[0]?.clientX ?? null; }} onTouchEnd={(event) => { if (touchStart.current === null) return; const delta = (event.changedTouches[0]?.clientX ?? touchStart.current) - touchStart.current; if (Math.abs(delta) > 55) delta < 0 ? next() : previous(); touchStart.current = null; }}>
    <img className="welcome-background" src={slide.image} alt={slide.alt} key={slide.image} fetchPriority={index===0?"high":"auto"}/>
    <div className="welcome-overlay"/>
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
  const [loggedIn,setLoggedIn]=useState(false); const [accessGranted,setAccessGranted]=useState(false); const [authChecking,setAuthChecking]=useState(true); const [introComplete,setIntroComplete]=useState(()=>localStorage.getItem("dmatch-intro-v2")==="complete");
  const [dark,setDark]=useState(()=>localStorage.getItem("dmatch-theme")!=="light");
  const [connection,setConnection]=useState<ConnectionState>("disconnected");
  const [markets,setMarkets]=useState<Market[]>(FALLBACK_MARKETS);
  const [selected,setSelected]=useState("R_100");
  const [ticks,setTicks]=useState<Record<string,Tick[]>>({});
  const [signals,setSignals]=useState<Signal[]>(()=>{try{const saved=JSON.parse(localStorage.getItem("dmatch-signals-v2")??"[]");return Array.isArray(saved)?saved.slice(0,80):[];}catch{return [];}});
  const [scanning,setScanning]=useState(false); const [botInfo,setBotInfo]=useState<{name:string;symbol:string;loadedAt:number}|null>(null); const [botError,setBotError]=useState("");
  const [query,setQuery]=useState("");
  const [signalFilter,setSignalFilter]=useState("ALL");
  const [mobileMenu,setMobileMenu]=useState(false);
  const [helpOpen,setHelpOpen]=useState(false);
  const feedRef=useRef<DerivFeed|null>(null); const tickRef=useRef<Record<string,Tick[]>>({});
  const watchSymbols=useMemo(()=>[selected,...markets.map(m=>m.symbol).filter(s=>s!==selected)].slice(0,13),[markets,selected]);
  const signalKeys=useRef(new Set(signals.map(s=>s.id))); const scanningRef=useRef(scanning); const lastSignalAtRef=useRef<Record<string,number>>({}); const openSignalSymbolsRef=useRef(new Set<string>());
  useEffect(()=>{document.documentElement.dataset.theme=dark?"dark":"light";document.querySelector('meta[name="theme-color"]')?.setAttribute("content",dark?"#0b0d10":"#f4f5f7");localStorage.setItem("dmatch-theme",dark?"dark":"light");},[dark]);
  useEffect(()=>{let alive=true;fetch("/api/session",{credentials:"same-origin"}).then(async r=>({ok:r.ok,data:await r.json()})).then(({ok,data})=>{if(alive&&ok&&data.authenticated){setLoggedIn(true);setAccessGranted(Boolean(data.accessGranted));}}).catch(()=>{}).finally(()=>{if(alive)setAuthChecking(false);});return()=>{alive=false;};},[]);
  useEffect(()=>{scanningRef.current=scanning;},[scanning]);
  useEffect(()=>{
    if(!loggedIn||!accessGranted)return;
    const resumeFeed=()=>{if(document.visibilityState==="visible")feedRef.current?.resume();};
    document.addEventListener("visibilitychange",resumeFeed);
    window.addEventListener("pageshow",resumeFeed);
    return()=>{document.removeEventListener("visibilitychange",resumeFeed);window.removeEventListener("pageshow",resumeFeed);};
  },[loggedIn,accessGranted]);
  useEffect(()=>{try{localStorage.setItem("dmatch-signals-v1",JSON.stringify(signals.slice(0,80)));}catch{}}
  ,[signals]);
  useEffect(()=>{openSignalSymbolsRef.current=new Set(signals.filter(s=>s.status==="OPEN").map(s=>s.symbol));signals.forEach(s=>{lastSignalAtRef.current[s.symbol]=Math.max(lastSignalAtRef.current[s.symbol]??0,s.createdAt);});},[signals]);
  useEffect(()=>{
    if(!loggedIn||!accessGranted)return;
    const feed=new DerivFeed({onState:setConnection,onMarkets:setMarkets,onTick:(symbol,tick)=>{
      if(!Number.isFinite(tick.quote)||!Number.isFinite(tick.epoch))return;
      const allTicks=[...(tickRef.current[symbol]??[]),tick].sort((a,b)=>a.epoch-b.epoch);const history=allTicks.filter(t=>t.historical).slice(-500);const live=allTicks.filter(t=>!t.historical).slice(-600);const next=[...history,...live].sort((a,b)=>a.epoch-b.epoch);tickRef.current={...tickRef.current,[symbol]:next};setTicks({...tickRef.current});
      if(tick.historical)return;
      const candidate=scanningRef.current?evaluateMatches(symbol,next):null;
      if(candidate&&!signalKeys.current.has(candidate.id)&&!openSignalSymbolsRef.current.has(symbol)&&Date.now()-(lastSignalAtRef.current[symbol]??0)>=7000){signalKeys.current.add(candidate.id);lastSignalAtRef.current[symbol]=candidate.createdAt;openSignalSymbolsRef.current.add(symbol);setSignals(old=>[candidate,...old].slice(0,80));}
      setSignals(old=>{let changed=false;const updated=old.map(s=>{if(s.symbol!==symbol||s.status!=="OPEN"||s.id===candidate?.id)return s;changed=true;const observed=(s.observedTicks??0)+1;if(observed<1)return {...s,observedTicks:observed};const won=tick.digit===s.digit;const status:Signal["status"]=won?"WON":"LOST";return {...s,observedTicks:observed,exit:tick.quote,status};});return changed?updated:old;});
    }});
    feedRef.current=feed;feed.connect();return()=>{feed.disconnect();feedRef.current=null;};
  },[loggedIn,accessGranted]);
  useEffect(()=>{if(!loggedIn||!accessGranted||connection!=="connected")return;feedRef.current?.setSubscriptions(watchSymbols);},[loggedIn,accessGranted,connection,watchSymbols]);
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
  const selectedMarket=markets.find(m=>m.symbol===selected)??markets[0];const selectedTicks=ticks[selected]??[];
  const replay=useMemo(()=>replayHistorical(selected,selectedTicks.filter(t=>t.historical)),[selected,selectedTicks]);
  const bestMatches=useMemo(()=>markets.map(m=>({market:m,signal:evaluateMatches(m.symbol,ticks[m.symbol]??[])})).filter(item=>item.signal!==null).sort((a,b)=>(b.signal?.confidence??0)-(a.signal?.confidence??0)||(b.signal?.patternMatches??0)-(a.signal?.patternMatches??0))[0]??null,[markets,ticks]);
  const current=selectedTicks.at(-1)?.quote;const previous=selectedTicks.at(-2)?.quote;
  const changeUp=current!==undefined&&previous!==undefined?current>=previous:true;
  const filteredMarkets=useMemo(()=>markets.filter(m=>(m.display_name+m.symbol).toLowerCase().includes(query.toLowerCase())),[markets,query]);
  const visibleSignals=useMemo(()=>signals.filter(s=>signalFilter==="ALL"||s.status===signalFilter),[signals,signalFilter]);
  const wins=signals.filter(s=>s.status==="WON").length;const losses=signals.filter(s=>s.status==="LOST").length;const settled=wins+losses;
  const winRate=settled?Math.round(wins/settled*100):null;const totalTicks=Object.values(ticks).reduce((n,a)=>n+a.length,0);
  if(!introComplete)return <WelcomeFlow onComplete={()=>{localStorage.setItem("dmatch-intro-v2","complete");setIntroComplete(true);}}/>;
  if(authChecking)return <main className="auth-loading"><img className="brand-image" src="/brand-mark.svg" alt="DMATCH AI logo"/><span>Checking secure session…</span></main>;
  if(!loggedIn)return <Login onLocalAuth={async(username)=>{try{const response=await fetch("/api/device-session",{method:"POST",headers:{"Content-Type":"application/json"},credentials:"same-origin",body:JSON.stringify({username})});const data=await response.json().catch(()=>({}));if(!response.ok)return data.error??`Account session unavailable (HTTP ${response.status}). Check the server session configuration.`;setLoggedIn(true);return null;}catch{return "The account session endpoint could not be reached. Please check the deployment and try again.";}}} onReplayIntro={()=>{localStorage.removeItem("dmatch-intro-v2");setIntroComplete(false);}}/>;
  if(!accessGranted)return <AccessGate onUnlock={()=>setAccessGranted(true)}/>;
  return <div className="app-shell"><aside className={`sidebar ${mobileMenu?"sidebar-open":""}`}><div className="brand side-brand"><img className="brand-image" src="/brand-mark.svg" alt="DMATCH AI logo"/><div><strong>DMATCH<span> AI</span></strong><small>MARKET INTELLIGENCE</small></div><button className="mobile-close icon-btn" onClick={()=>setMobileMenu(false)}><X size={18}/></button></div><div className="side-label">WORKSPACE</div><button className="nav-link active"><LayoutDashboard size={17}/> Overview</button><button className="nav-link" onClick={()=>document.getElementById("markets")?.scrollIntoView({behavior:"smooth"})}><Activity size={17}/> Live markets</button><button className="nav-link" onClick={()=>document.getElementById("signals")?.scrollIntoView({behavior:"smooth"})}><Zap size={17}/> Signal history</button><div className="side-label side-label-spaced">PREFERENCES</div><button className="nav-link" onClick={()=>setDark(!dark)}>{dark?<Sun size={17}/>:<Moon size={17}/>} {dark?"Light appearance":"Dark appearance"}</button><div className="sidebar-bottom"><div className="feed-card"><div className="feed-card-top"><span className={connection==="connected"?"live-dot":"idle-dot"}/><span>{connection==="connected"?"PUBLIC FEED ONLINE":"CONNECTING FEED"}</span></div><p>Deriv public market data</p><small>Public market data</small></div><button className="nav-link logout" onClick={async()=>{await fetch("/api/logout",{method:"POST",credentials:"same-origin"}).catch(()=>{});setLoggedIn(false);setAccessGranted(false);}}><LogOut size={17}/> Sign out</button></div></aside>
  {mobileMenu&&<button className="scrim" onClick={()=>setMobileMenu(false)} aria-label="Close menu"/>}
  <main className="main-area"><header className="topbar"><div className="topbar-left"><button className="icon-btn mobile-menu-btn" onClick={()=>setMobileMenu(true)}><Menu size={19}/></button><div className="crumb">Workspace <span>/</span> <b>Overview</b></div></div><div className="topbar-right"><div className={`connection-pill ${connection}`}><span className="status-dot"/>{connection==="connected"?"Live connection":connection==="connecting"?"Connecting":connection==="error"?"Feed error":"Reconnecting"}</div><button className="icon-btn" title="Help" aria-expanded={helpOpen} onClick={()=>setHelpOpen(!helpOpen)}><CircleHelp size={18}/></button><div className="avatar">DM</div></div></header>
  {helpOpen&&<aside className="help-panel"><div className="help-panel-head"><b>DMATCH quick guide</b><button className="icon-btn" onClick={()=>setHelpOpen(false)} aria-label="Close help"><X size={15}/></button></div><p><b>Live feed</b> uses Deriv public market data. No trading token is needed for market monitoring.</p><p><b>Watchlist</b> streams all 13 configured Volatility indices together.</p><p><b>Matches scanner</b> studies last-digit transitions using Deriv quote precision. A published candidate is settled against the next live tick.</p><p><b>Historical replay</b> measures one-tick Matches outcomes separately from live signals.</p></aside>}<div className="content"><section className="page-heading"><div><div className="eyebrow">DMATCH MARKET INTELLIGENCE</div><h1>Market overview</h1><p>Monitor synthetic indices and observe emerging tick behaviour.</p></div><div className="heading-actions"><button className="icon-btn bordered" onClick={()=>setDark(!dark)}>{dark?<Sun size={17}/>:<Moon size={17}/>}</button></div></section>
  <section className="scan-workbench panel">
  <div className="scan-workbench-copy">
    <div className="eyebrow">LIVE DIGIT INTELLIGENCE · DERIV</div>
    <h2>{scanning?"Scanner is active":"Ready when you are."}</h2>
    <p>{scanning?"Monitoring the supported Volatility markets for a historically observed Matches digit.":"Start the scan to analyse the Volatility watchlist and surface the strongest available Matches setup."}</p>
    <div className="scan-workbench-meta"><span className={connection==="connected"?"live-dot":"idle-dot"}/>{connection==="connected"?"LIVE DERIV FEED":connection==="connecting"?"CONNECTING TO DERIV":"WAITING FOR MARKET FEED"}<span className="meta-divider"/>{selectedMarket?.symbol??selected}<span className="meta-divider"/>BEST: {bestMatches?`${bestMatches.market.symbol} · DIGIT ${bestMatches.signal?.digit}`:"Building sample"}<span className="meta-divider"/>AUTO-REFRESH · 7 SEC</div>
  </div>
  <div className="scan-workbench-controls">
    <label htmlFor="scan-market">ANALYSIS MARKET</label>
    <div className="select-wrap"><select id="scan-market" value={selected} onChange={e=>setSelected(e.target.value)}>{markets.map(m=><option key={m.symbol} value={m.symbol}>{m.display_name}</option>)}</select><ChevronDown size={15}/></div>
    <label htmlFor="matches-xml">DERIV DBOT XML · OPTIONAL</label>
    <div className="bot-upload-row"><label className="bot-upload-btn" htmlFor="matches-xml"><Upload size={15}/>{botInfo?"Replace XML bot":"Load Matches XML"}</label><input id="matches-xml" type="file" accept=".xml,text/xml,application/xml" onChange={handleBotUpload}/><span className={botInfo?"bot-loaded":"bot-empty"}>{botInfo?"READY · "+botInfo.symbol:"No bot loaded"}</span></div>
    {botInfo&&<div className="bot-file-name" title={botInfo.name}>{botInfo.name}</div>}
    {botError&&<div className="bot-upload-error" role="alert">{botError}</div>}
    <button className="scan-primary" onClick={()=>setScanning(value=>!value)}><span>{scanning?<Activity size={18}/>:<Zap size={18}/>}</span>{scanning?"Pause live scan":"Start Matches scan"}<ArrowUpRight size={17}/></button>
  </div>
</section>
<section className="market-layout" id="markets"><article className="panel chart-panel"><div className="panel-header"><div><div className="eyebrow">LIVE INSTRUMENT</div><h2>{selectedMarket?.display_name??"Select a market"}</h2><div className="symbol-line">{selected} <span className="market-tag">SYNTHETIC</span></div></div><div className="select-wrap"><select value={selected} onChange={e=>setSelected(e.target.value)}>{markets.map(m=><option key={m.symbol} value={m.symbol}>{m.display_name}</option>)}</select><ChevronDown size={15}/></div></div><div className="price-row"><div><div className="price-value">{current===undefined?"Waiting for live ticks":fmt(current,5)}</div><div className={`price-change ${changeUp?"up":"down"}`}>{current===undefined?"No quote received yet":<>{changeUp?<TrendingUp size={14}/>:<TrendingDown size={14}/>} {changeUp?"Tick moved higher":"Tick moved lower"}</>}</div></div><div className="price-meta"><span>LAST QUOTE</span><b>{selectedTicks.length?time(selectedTicks.at(-1)!.epoch*1000):"—"}</b></div></div><div className="chart-wrap"><div className="chart-label">LIVE CANDLE CHART <span>5-SECOND CANDLES · {selectedTicks.filter(t=>!t.historical).length} LIVE TICKS</span></div><CandleChart ticks={selectedTicks}/><div className="chart-axis"><span>Oldest</span><span>Latest</span></div></div><div className="digit-tape"><span>LAST DIGITS</span>{selectedTicks.filter(t=>!t.historical).slice(-10).map((tick,index)=><b key={tick.epoch+"-"+index}>{tick.digit??"—"}</b>)}{selectedTicks.filter(t=>!t.historical).length===0&&<small>Waiting for digit data</small>}</div>
  <div className="chart-footer"><div><span className="legend-dot"/><span>Live tick stream</span></div><span>Quotes supplied by Deriv public WebSocket</span></div></article>
  <article className="panel market-list-panel"><div className="panel-header compact"><div><div className="eyebrow">INSTRUMENT UNIVERSE</div><h2>Markets <span className="count-badge">{markets.length}</span></h2></div><button className="icon-btn" title="Focus market search" onClick={()=>document.querySelector<HTMLInputElement>(".market-search input")?.focus()}><Search size={17}/></button></div><div className="market-search"><Search size={15}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Find an index..."/></div><div className="market-list">{filteredMarkets.map(m=>{const arr=ticks[m.symbol]??[];const last=arr.at(-1)?.quote;const prev=arr.at(-2)?.quote;const up=last!==undefined&&prev!==undefined?last>=prev:true;return <button key={m.symbol} className={`market-row ${selected===m.symbol?"selected":""}`} onClick={()=>setSelected(m.symbol)}><span className="market-icon"><Activity size={15}/></span><span className="market-name"><b>{m.display_name}</b><small>{m.symbol}</small></span><span className="market-quote"><b>{last===undefined?"—":fmt(last,3)}</b><small className={up?"text-green":"text-red"}>{arr.length?(up?"UP TICK":"DOWN TICK"):watchSymbols.includes(m.symbol)?"WAITING":"NOT WATCHED"}</small></span></button>;})}</div><div className="market-list-foot"><span className="live-dot"/> All 13 core Volatility instruments monitored</div></article></section>
    <section className="metrics-grid"><article className="metric-card"><div className="metric-top"><span>FEED STATUS</span><Radio size={16}/></div><div className="metric-value metric-status"><span className={connection==="connected"?"live-dot":"idle-dot"}/>{connection==="connected"?"Connected":connection==="connecting"?"Connecting":"Offline"}</div><div className="metric-foot">{markets.length} instruments available</div></article><article className="metric-card"><div className="metric-top"><span>TICKS BUFFERED</span><Activity size={16}/></div><div className="metric-value">{totalTicks.toLocaleString()}</div><div className="metric-foot">Recent samples held in memory</div></article><article className="metric-card"><div className="metric-top"><span>SETUPS DETECTED</span><Zap size={16}/></div><div className="metric-value">{signals.length}</div><div className="metric-foot">{signals.filter(s=>s.status==="OPEN").length} open · {wins} won / {losses} lost</div></article><article className="metric-card"><div className="metric-top"><span>OBSERVED WIN RATE</span><Gauge size={16}/></div><div className="metric-value">{winRate===null?"—":winRate+"%"}</div><div className="metric-foot">{settled<30?`${settled} settled · early sample`:`${settled} settled observations`}</div></article></section>
  <section className="lower-grid"><article className="panel scanner-panel"><div className="panel-header compact"><div><div className="eyebrow">MATCHES ENGINE</div><h2>Digit analysis</h2></div><span className={`engine-badge ${scanning?"engine-on":""}`}><span/> {scanning?"RUNNING":"PAUSED"}</span></div><div className="engine-body"><div className="engine-icon"><Command size={21}/></div><div className="engine-copy"><b>Conditional last-digit model</b><p>Reads the final digit using Deriv quote precision, studies historical next-digit outcomes after the current digit, and only publishes a candidate after a minimum sample of comparable transitions.</p></div></div><div className="engine-stats"><div><span>HISTORICAL SAMPLE</span><b>Up to 600 ticks</b></div><div><span>MINIMUM MATCHES</span><b>12 transitions</b></div><div><span>CONTRACT</span><b>Matches · 1 tick</b></div></div><div className="backtest-strip"><div><span>HISTORICAL REPLAY</span><b>{replay.winRate===null?"Awaiting history":`${replay.winRate}%${replay.trades<20?" · EARLY SAMPLE":""}`}</b></div><div><span>REPLAYED SETUPS</span><b>{replay.trades} · {replay.wins}W / {replay.losses}L</b></div></div><div className="replay-note">Historical conditional frequency · one-tick Matches outcome · observed sample rate is not a guaranteed probability of the next trade.</div></article>
  <article className="panel signal-panel" id="signals"><div className="panel-header compact"><div><div className="eyebrow">LATEST DETECTIONS</div><h2>Signal activity</h2></div><div className="signal-tools"><select value={signalFilter} onChange={e=>setSignalFilter(e.target.value)} aria-label="Filter signal history"><option value="ALL">All</option><option value="OPEN">Open</option><option value="WON">Won</option><option value="LOST">Lost</option></select><span className="count-badge">{visibleSignals.length}</span></div></div>{visibleSignals.length===0?<div className="empty-state"><div className="empty-icon"><Activity size={21}/></div><b>{signals.length===0?"Waiting for a qualifying pattern":"No signals in this filter"}</b><p>{signals.length===0?"As live ticks arrive, the scanner will publish observations here.":"Choose another outcome filter to view recorded detections."}</p></div>:<div className="signal-list">{visibleSignals.slice(0,10).map(s=><div className="signal-row" key={s.id}><div className="signal-direction matches"><Hash size={17}/></div><div className="signal-detail"><b>{s.symbol} <span>MATCHES {s.digit}</span></b><small>{s.reason} · {time(s.createdAt)}</small><small>Entry {fmt(s.reference,5)} · Exit {s.exit===undefined?"—":fmt(s.exit,5)} · 1 tick</small></div><div className="signal-score"><b>{s.confidence}%</b><small>sample</small></div><span className={`outcome ${s.status.toLowerCase()}`}>{s.status}</span></div>)}</div>}</article></section>
  <footer className="app-footer"><span>DMATCH AI <i>·</i> LIVE MARKET INTELLIGENCE</span><span><span className="live-dot"/> DERIV SYNTHETIC MARKETS</span></footer></div></main></div>;
}
