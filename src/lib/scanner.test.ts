import { describe, expect, it } from "vitest";
import { analyseDigits, evaluateMatches, replayHistorical } from "./scanner";
import type { Tick } from "../types";

function digitTicks(digits:number[],historical=false):Tick[]{
  return digits.map((digit,index)=>({epoch:index+1,quote:1000+index/100,digit,historical}));
}
function risingTransitionPattern(){
  const digits=Array.from({length:1000},(_,i)=>i%10);
  let nineCount=0;
  for(let i=0;i<digits.length-1;i++){
    if(digits[i]===9){
      nineCount++;
      if(i>=900||nineCount%2===0)digits[i+1]=1;
    }
  }
  digits[digits.length-1]=9;
  return digits;
}

describe("rolling digit analysis",()=>{
  it("waits until the complete 1000-tick baseline exists",()=>{
    expect(analyseDigits(digitTicks(Array(999).fill(7)))).toBeNull();
    expect(evaluateMatches("R_100",digitTicks(Array(999).fill(7)))).toBeNull();
  });
  it("reports the strongest current-to-next digit transition and recent frequency change",()=>{
    const analysis=analyseDigits(digitTicks(risingTransitionPattern()));
    expect(analysis).not.toBeNull();
    expect(analysis?.sampleSize).toBe(1000);
    expect(analysis?.digitStats).toHaveLength(10);
    expect(analysis?.recentSampleSize).toBe(100);
    expect(analysis?.currentDigit).toBe(9);
    expect(analysis?.targetDigit).toBe(1);
    expect(analysis?.recentFrequency).toBeGreaterThan(analysis?.targetFrequency??100);
  });
  it("qualifies a signal only after the long and short window rules pass",()=>{
    const signal=evaluateMatches("R_100",digitTicks(risingTransitionPattern()));
    expect(signal?.direction).toBe("MATCHES");
    expect(signal?.digit).toBe(1);
    expect(signal?.sampleSize).toBe(1000);
    expect(signal?.recentSampleSize).toBe(100);
    expect(signal?.status).toBe("OPEN");
  });
  it("replays a qualified 1000-tick signal against the following tick",()=>{
    const replay=replayHistorical("R_100",digitTicks([...risingTransitionPattern(),1],true));
    expect(replay.trades).toBe(1);
    expect(replay.wins).toBe(1);
    expect(replay.winRate).toBe(100);
  });
  it("does not mix live ticks into historical replay",()=>{
    const digits=risingTransitionPattern();
    expect(replayHistorical("R_100",digitTicks(digits,false)).trades).toBe(0);
  });
  it("does not count a replay result without a following tick",()=>{
    const replay=replayHistorical("R_100",digitTicks(risingTransitionPattern(),true));
    expect(replay.trades).toBe(0);
    expect(replay.winRate).toBeNull();
  });
  it("keeps distinct Deriv ticks that share the same one-second epoch",()=>{
    const ticks=digitTicks(risingTransitionPattern());
    ticks[1].epoch=ticks[0].epoch;
    expect(analyseDigits(ticks)?.sampleSize).toBe(1000);
  });
  it("ignores ticks without a valid last digit",()=>{
    const ticks=digitTicks([...risingTransitionPattern(),9]);
    ticks[50].digit=undefined;
    expect(analyseDigits(ticks)).not.toBeNull();
  });
});
