import type { Signal, Tick } from "../types";

export type DigitMetric = {
  digit: number;
  baselineFrequency: number;
  recentFrequency: number;
  frequencyLift: number | null;
  transitionRate: number;
  recentTransitionRate: number;
  transitionSamples: number;
  recentTransitionSamples: number;
  recentTransitionHits: number;
};
export type TransitionCandidate = {
  digit: number;
  baselineRate: number;
  recentRate: number;
  baselineSamples: number;
  recentSamples: number;
  recentHits: number;
  lift: number | null;
  change: number;
};
export type DigitAnalysis = {
  digitStats: DigitMetric[];
  sampleSize: number;
  recentSampleSize: number;
  topDigit: number;
  secondDigit: number;
  leastDigit: number;
  currentDigit: number;
  currentDigitRank: number;
  currentDigitFrequency: number;
  currentDigitRecentFrequency: number;
  currentDigitFrequencyLift: number | null;
  transitionCandidates: TransitionCandidate[];
  walkForwardAccuracy: number | null;
  baselineAccuracy: number | null;
  walkForwardSamples: number;
};

type TransitionStats = { contexts: number; hits: number; rate: number };

function cleanTicks(ticks: Tick[]): Tick[] {
  return ticks.filter((tick) => Number.isFinite(tick.epoch) && Number.isFinite(tick.quote)
    && Number.isInteger(tick.digit) && tick.digit! >= 0 && tick.digit! <= 9)
    .slice().sort((a, b) => a.epoch - b.epoch);
}
function pct(value: number): number { return Math.round(value * 1000) / 10; }
function ratio(recent: number, baseline: number): number | null {
  return baseline > 0 ? Math.round((recent / baseline) * 100) / 100 : null;
}
function countDigit(digits: number[], target: number): number {
  return digits.reduce((count, digit) => count + Number(digit === target), 0);
}
function transitionStats(digits: number[], from: number, to: number): TransitionStats {
  let contexts = 0, hits = 0;
  for (let i = 0; i < digits.length - 1; i += 1) {
    if (digits[i] === from) { contexts += 1; if (digits[i + 1] === to) hits += 1; }
  }
  return { contexts, hits, rate: contexts ? hits / contexts : 0 };
}
function transitionRow(digits: number[], from: number): TransitionCandidate[] {
  const overall = Array.from({length:10},(_,d)=>countDigit(digits,d)/Math.max(1,digits.length));
  const recent = digits.slice(-100);
  return Array.from({length:10},(_,digit)=>{
    const base=transitionStats(digits,from,digit), near=transitionStats(recent,from,digit);
    const baseRate=(base.hits+2*overall[digit])/(base.contexts+2);
    const nearRate=(near.hits+2*(countDigit(recent,digit)/Math.max(1,recent.length)))/(near.contexts+2);
    return {digit,baselineRate:pct(baseRate),recentRate:pct(nearRate),
      baselineSamples:base.contexts,recentSamples:near.contexts,recentHits:near.hits,
      lift:ratio(nearRate,baseRate),change:pct(nearRate-baseRate)};
  }).sort((a,b)=>b.recentRate-a.recentRate||b.recentHits-a.recentHits||a.digit-b.digit);
}
function walkForwardValidation(digits: number[]): {model:number|null;baseline:number|null;samples:number} {
  if(digits.length<120)return {model:null,baseline:null,samples:0};
  const start=Math.max(100,digits.length-200);
  let modelHits=0,baseHits=0,samples=0;
  for(let index=start;index<digits.length-1;index+=1){
    const history=digits.slice(Math.max(0,index-500),index);
    if(history.length<100)continue;
    const current=digits[index];
    const counts=Array.from({length:10},(_,d)=>countDigit(history,d));
    const rates=counts.map(n=>n/history.length);
    const transitions=Array.from({length:10},()=>0);
    let contexts=0;
    for(let i=0;i<history.length-1;i+=1)if(history[i]===current){contexts+=1;transitions[history[i+1]]+=1;}
    const posterior=transitions.map((hits,d)=>(hits+2*rates[d])/(contexts+2));
    const prediction=posterior.reduce((best,value,d)=>value>posterior[best]?d:best,0);
    const baseline=counts.reduce((best,value,d)=>value>counts[best]?d:best,0);
    if(prediction===digits[index+1])modelHits+=1;
    if(baseline===digits[index+1])baseHits+=1;
    samples+=1;
  }
  return samples?{model:pct(modelHits/samples),baseline:pct(baseHits/samples),samples}:{model:null,baseline:null,samples:0};
}

/** 1,000-tick frequency ranks and next-digit transition behaviour; not a forecast guarantee. */
export function analyseDigits(ticks: Tick[]): DigitAnalysis | null {
  const all=cleanTicks(ticks).slice(-1000);
  if(all.length<1000)return null;
  const digits=all.map(t=>t.digit!);
  const recent=digits.slice(-100);
  const counts=Array.from({length:10},(_,digit)=>countDigit(digits,digit));
  const recentCounts=Array.from({length:10},(_,digit)=>countDigit(recent,digit));
  const ranked=Array.from({length:10},(_,digit)=>digit).sort((a,b)=>counts[b]-counts[a]||a-b);
  const currentDigit=digits[digits.length-1];
  const transitions=transitionRow(digits,currentDigit);
  const stats=Array.from({length:10},(_,digit)=>{
    const base=transitionStats(digits,currentDigit,digit), near=transitionStats(recent,currentDigit,digit);
    const baseFreq=counts[digit]/1000, recentFreq=recentCounts[digit]/100;
    return {digit,baselineFrequency:pct(baseFreq),recentFrequency:pct(recentFreq),
      frequencyLift:ratio(recentFreq,baseFreq),transitionRate:pct(base.rate),
      recentTransitionRate:pct(near.rate),transitionSamples:base.contexts,
      recentTransitionSamples:near.contexts,recentTransitionHits:near.hits};
  });
  const validation=walkForwardValidation(digits);
  const currentRank=ranked.indexOf(currentDigit)+1;
  return {
    digitStats:stats,sampleSize:1000,recentSampleSize:100,
    topDigit:ranked[0],secondDigit:ranked[1],leastDigit:ranked[ranked.length-1],
    currentDigit,currentDigitRank:currentRank,
    currentDigitFrequency:pct(counts[currentDigit]/1000),
    currentDigitRecentFrequency:pct(recentCounts[currentDigit]/100),
    currentDigitFrequencyLift:ratio(recentCounts[currentDigit]/100,counts[currentDigit]/1000),
    transitionCandidates:transitions.slice(0,3),
    walkForwardAccuracy:validation.model,baselineAccuracy:validation.baseline,
    walkForwardSamples:validation.samples,
  };
}

const MIN_LONG_CONTEXTS=20;
const MIN_RECENT_CONTEXTS=8;
const MIN_RECENT_HITS=3;

/**
 * Entry is event-driven: the current live digit is the source digit, and the
 * target is the strongest historically observed next digit for that source.
 * Require a material recent-vs-baseline transition-rate increase and enough
 * observations. A score ranks evidence; it is not a probability.
 */
export function evaluateMatches(symbol:string,ticks:Tick[]):Signal|null {
  if(!symbol)return null;
  const all=cleanTicks(ticks).slice(-1000);
  if(all.length!==1000)return null;
  const digits=all.map(t=>t.digit!);
  const currentDigit=digits[digits.length-1];
  const candidates=transitionRow(digits,currentDigit);
  const winner=candidates.find(c=>c.baselineSamples>=MIN_LONG_CONTEXTS
    &&c.recentSamples>=MIN_RECENT_CONTEXTS&&c.recentHits>=MIN_RECENT_HITS
    &&c.change>=12&&c.recentRate>=Math.max(20,c.baselineRate*1.5));
  if(!winner)return null;
  const latest=all[all.length-1];
  const createdAt=Math.round(latest.epoch*1000);
  const patternKey=`${currentDigit}>${winner.digit}`;
  const score=Math.min(99,Math.max(1,Math.round(winner.change*1.5
    +Math.min(20,winner.recentHits*2)+Math.min(15,(winner.lift??1)*5))));
  return {
    id:`${symbol}-MATCH-${patternKey}-${latest.epoch}-${latest.quote}`,
    symbol,direction:"MATCHES",digit:winner.digit,patternKey,
    reference:latest.quote,createdAt,confidence:score,
    reason:`Trigger digit ${currentDigit} → MATCH ${winner.digit} · recent transition ${winner.recentRate}% vs baseline ${winner.baselineRate}% · ${winner.recentHits}/${winner.recentSamples} recent contexts · ${winner.baselineSamples} baseline contexts`,
    patternMatches:winner.baselineSamples,status:"OPEN",sampleSize:1000,recentSampleSize:100,
    targetFrequency:pct(countDigit(digits,winner.digit)/1000),
    recentFrequency:pct(countDigit(digits.slice(-100),winner.digit)/100),
    transitionRate:winner.baselineRate,recentTransitionRate:winner.recentRate,
    recentTransitionSamples:winner.recentSamples,frequencyLift:ratio(countDigit(digits.slice(-100),winner.digit)/100,countDigit(digits,winner.digit)/1000),
    transitionLift:winner.lift,
  };
}

/** Kept for compatibility with older tests and integrations; not used by live execution. */
export function evaluateQuickMatches(symbol:string,ticks:Tick[]):Signal|null {
  return evaluateMatches(symbol,ticks);
}
export function settleOnNextTick(signal:Signal,tickSymbol:string,tick:Tick):Signal {
  if(signal.status!=="OPEN"||signal.symbol!==tickSymbol||tick.historical
    ||!Number.isFinite(signal.createdAt)||!Number.isFinite(tick.epoch)
    ||tick.epoch*1000<=signal.createdAt||!Number.isFinite(tick.quote)
    ||!Number.isInteger(tick.digit)||tick.digit!<0||tick.digit!>9)return signal;
  return {...signal,status:"EXPIRED"};
}
export function isSignalFresh(signal:Signal,now=Date.now(),maxAgeMs=10_000):boolean {
  return signal.status==="OPEN"&&Number.isFinite(signal.createdAt)&&Number.isFinite(now)
    &&Number.isFinite(maxAgeMs)&&maxAgeMs>0&&now>=signal.createdAt&&now-signal.createdAt<=maxAgeMs;
}
