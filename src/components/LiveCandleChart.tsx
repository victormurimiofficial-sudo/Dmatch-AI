import { useEffect, useRef } from "react";
import { CandlestickSeries, ColorType, createChart, type IChartApi, type ISeriesApi, type UTCTimestamp } from "lightweight-charts";
import type { Candle } from "../lib/candles";

export default function LiveCandleChart({candles,dark}:{candles:Candle[];dark:boolean}) {
  const host=useRef<HTMLDivElement|null>(null);
  const chart=useRef<IChartApi|null>(null);
  const series=useRef<ISeriesApi<"Candlestick">|null>(null);
  const fitted=useRef(false);
  useEffect(()=>{
    const node=host.current;if(!node)return;
    const line=dark?"#252b34":"#e7eaf0";
    const instance=createChart(node,{
      width:node.clientWidth,height:280,autoSize:true,
      layout:{background:{type:ColorType.Solid,color:dark?"#111419":"#ffffff"},textColor:dark?"#929aa7":"#687281",fontFamily:"'DM Sans', sans-serif",fontSize:11},
      grid:{vertLines:{color:line},horzLines:{color:line}},
      rightPriceScale:{borderColor:line,scaleMargins:{top:.12,bottom:.12}},
      timeScale:{borderColor:line,timeVisible:true,secondsVisible:false,rightOffset:5,barSpacing:11},
      crosshair:{vertLine:{color:dark?"#596273":"#9ba4b3",labelBackgroundColor:"#d92735"},horzLine:{color:dark?"#596273":"#9ba4b3",labelBackgroundColor:"#d92735"}},
      handleScroll:{mouseWheel:true,pressedMouseMove:true,horzTouchDrag:true,vertTouchDrag:false},
      handleScale:{mouseWheel:true,pinch:true,axisPressedMouseMove:true}
    });
    const candleSeries=instance.addSeries(CandlestickSeries,{
      upColor:"#20a879",downColor:"#e24a58",borderUpColor:"#20a879",borderDownColor:"#e24a58",
      wickUpColor:"#20a879",wickDownColor:"#e24a58"
    });
    chart.current=instance;series.current=candleSeries;
    const observer=new ResizeObserver(entries=>{const width=entries[0]?.contentRect.width;if(width)instance.applyOptions({width});});
    observer.observe(node);
    return()=>{observer.disconnect();instance.remove();chart.current=null;series.current=null;fitted.current=false;};
  },[dark]);
  useEffect(()=>{
    const target=series.current;if(!target)return;
    const data=candles.slice(-240).map(c=>({time:c.epoch as UTCTimestamp,open:c.open,high:c.high,low:c.low,close:c.close})).sort((a,b)=>Number(a.time)-Number(b.time));
    target.setData(data);
    if(data.length&&!fitted.current){chart.current?.timeScale().fitContent();fitted.current=true;}
  },[candles,dark]);
  return <div className="live-candle-chart-wrap"><div className="live-candle-chart" ref={host}/>{candles.length<3&&<div className="live-candle-empty">Waiting for Deriv historical OHLC candles…</div>}</div>;
}
