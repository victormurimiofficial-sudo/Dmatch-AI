import type { Signal, Tick } from "../types";

export type DigitMetric = {digit:number;baselineFrequency:number;recentFrequency:number;frequencyLift:number;transitionRate:number;recentTransitionRate:number;transitionSamples:number;recentTransitionSamples:number};
export type DigitAnalysis = {
  digitStats: DigitMetric[];
  sampleSize: number;
  recentSampleSize: number;
  targetFrequency: number;
  recentFrequency: number;
  transitionRate: number;
  recentTransitionRate: number;
  transitionSamples: number;
  recentTransitionSamples: number;
  frequencyLift: number;
  transitionLift: number;
  strength: number;
  currentDigit: number;
  targetDigit: number;
};

function cleanTicks(ticks: Tick[]): Tick[] {
  const sorted = ticks
    .filter(t => Number.isFinite(t.epoch) && Number.isFinite(t.quote) && Number.isInteger(t.digit) && t.digit! >= 0 && t.digit! <= 9)
    .sort((a,b) => a.epoch-b.epoch);
  // Deriv timestamps have one-second precision. Keep distinct prices that arrive
  // within the same second; collapsing by epoch silently deletes real tick events.
  const unique = new Map<string,Tick>();
  for (const tick of sorted) unique.set(`${tick.epoch}:${tick.quote}`,tick);
  return [...unique.values()];
}

function countDigit(digits: number[], target: number) {
  return digits.reduce((n,d)=>n+(d===target?1:0),0);
}

function transitionStats(digits: number[], from: number, to: number) {
  let contexts=0,hits=0;
  for(let i=0;i<digits.length-1;i++){
    if(digits[i]===from){contexts++;if(digits[i+1]===to)hits++;}
  }
  return {contexts,hits,rate:(hits+1)/(contexts+10)};
}

/**
 * Dmatch rolling-window model:
 * - Long window: up to 1,000 observed ticks.
 * - Short window: latest 100 observed ticks.
 * - Studies overall digit frequency and conditional transitions (e.g. 9 -> 1).
 * - Compares recent behaviour with the longer baseline and requires adequate samples.
 * The displayed strength is a screening score, not a forecast or guaranteed win probability.
 */
export function analyseDigits(ticks: Tick[]): DigitAnalysis | null {
  const all=cleanTicks(ticks).slice(-1000);
  if(all.length<1000)return null;
  const digits=all.map(t=>t.digit!);
  const recent=digits.slice(-100);
  const currentDigit=digits[digits.length-1];
  const candidates=Array.from({length:10},(_,targetDigit)=>{
    const longTransition=transitionStats(digits,currentDigit,targetDigit);
    const recentTransition=transitionStats(recent,currentDigit,targetDigit);
    const targetFrequency=countDigit(digits,targetDigit)/digits.length;
    const recentFrequency=countDigit(recent,targetDigit)/recent.length;
    const frequencyLift=recentFrequency/Math.max(targetFrequency,0.001);
    const transitionLift=recentTransition.rate/Math.max(longTransition.rate,0.001);
    const blendedTransition=longTransition.rate*.65+recentTransition.rate*.35;
    const blendedFrequency=targetFrequency*.35+recentFrequency*.65;
    const expected=Math.max(0.1,targetFrequency);
    const strength=Math.round(Math.min(99,Math.max(0,(blendedTransition*.55+blendedFrequency*.45-expected)*420)));
    return {targetDigit,longTransition,recentTransition,targetFrequency,recentFrequency,frequencyLift,transitionLift,blendedTransition,strength};
  }).sort((a,b)=>b.strength-a.strength);
  const best=candidates[0];
  if(!best)return null;
  return {
    digitStats:candidates.slice().sort((a,b)=>a.targetDigit-b.targetDigit).map(item=>({digit:item.targetDigit,baselineFrequency:Math.round(item.targetFrequency*1000)/10,recentFrequency:Math.round(item.recentFrequency*1000)/10,frequencyLift:Math.round(item.frequencyLift*100)/100,transitionRate:Math.round(item.longTransition.rate*1000)/10,recentTransitionRate:Math.round(item.recentTransition.rate*1000)/10,transitionSamples:item.longTransition.contexts,recentTransitionSamples:item.recentTransition.contexts})),
    sampleSize:all.length,recentSampleSize:recent.length,
    targetFrequency:Math.round(best.targetFrequency*1000)/10,
    recentFrequency:Math.round(best.recentFrequency*1000)/10,
    transitionRate:Math.round(best.longTransition.rate*1000)/10,
    recentTransitionRate:Math.round(best.recentTransition.rate*1000)/10,
    transitionSamples:best.longTransition.contexts,
    recentTransitionSamples:best.recentTransition.contexts,
    frequencyLift:Math.round(best.frequencyLift*100)/100,
    transitionLift:Math.round(best.transitionLift*100)/100,
    strength:best.strength,currentDigit,targetDigit:best.targetDigit
  };
}

export function evaluateMatches(symbol: string, ticks: Tick[]): Signal | null {
  const usable=cleanTicks(ticks).slice(-1000);
  const analysis=analyseDigits(usable);
  if(!analysis)return null;
  const rising=analysis.recentFrequency>analysis.targetFrequency*1.12||analysis.recentTransitionRate>analysis.transitionRate*1.12;
  const elevated=analysis.recentFrequency>=11||analysis.recentTransitionRate>=14;
  if(analysis.transitionSamples<18||analysis.recentTransitionSamples<3||!rising||!elevated||analysis.strength<12)return null;
  const latest=usable[usable.length-1];
  return {
    id:`${symbol}-MATCH-${analysis.currentDigit}-${analysis.targetDigit}-${latest.epoch}`,
    symbol,direction:"MATCHES",digit:analysis.targetDigit,reference:latest.quote,
    createdAt:Date.now(),confidence:analysis.strength,
    reason:`Digit ${analysis.currentDigit} → ${analysis.targetDigit} · ${analysis.transitionSamples} long-window transitions · recent frequency ${analysis.recentFrequency}% vs ${analysis.targetFrequency}% baseline`,
    patternMatches:analysis.transitionSamples,repeatWinRate:analysis.strength,status:"OPEN",observedTicks:0,
    sampleSize:analysis.sampleSize,recentSampleSize:analysis.recentSampleSize,
    targetFrequency:analysis.targetFrequency,recentFrequency:analysis.recentFrequency,
    transitionRate:analysis.transitionRate,recentTransitionRate:analysis.recentTransitionRate,
    recentTransitionSamples:analysis.recentTransitionSamples,
    frequencyLift:analysis.frequencyLift,transitionLift:analysis.transitionLift
  };
}

export type ReplaySummary = { trades:number;wins:number;losses:number;winRate:number|null };
export function replayHistorical(symbol:string,ticks:Tick[]):ReplaySummary {
  const history=cleanTicks(ticks.filter(t=>t.historical));
  let wins=0,losses=0,nextIndex=0;
  for(let i=999;i+1<history.length;i++){
    if(i<nextIndex)continue;
    const candidate=evaluateMatches(symbol,history.slice(0,i+1));
    if(!candidate)continue;
    if(history[i+1].digit===candidate.digit)wins++;else losses++;
    nextIndex=i+1;
  }
  const trades=wins+losses;
  return {trades,wins,losses,winRate:trades?Math.round(wins/trades*100):null};
}
