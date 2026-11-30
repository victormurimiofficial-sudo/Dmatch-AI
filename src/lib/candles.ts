export type Candle = { epoch:number; open:number; high:number; low:number; close:number };
const WS_URL="wss://api.derivws.com/trading/v1/options/ws/public";
export class DerivCandleFeed {
  private socket:WebSocket|null=null;
  private symbol="";
  private stopped=false;
  private retryTimer:number|undefined;
  private retry=0;
  private subscriptionId:string|null=null;
  private onCandles:(symbol:string,candles:Candle[])=>void;
  private onState:(state:"connecting"|"connected"|"disconnected"|"error")=>void;
  constructor(onCandles:(symbol:string,candles:Candle[])=>void,onState:(state:"connecting"|"connected"|"disconnected"|"error")=>void){this.onCandles=onCandles;this.onState=onState;}
  connect(symbol:string){
    this.symbol=symbol;this.stopped=false;this.onState("connecting");
    try{
      this.socket=new WebSocket(WS_URL);
      this.socket.onopen=()=>{this.retry=0;this.onState("connected");this.request();};
      this.socket.onmessage=(event)=>{try{this.handle(JSON.parse(String(event.data)) as Record<string,any>);}catch{this.onState("error");}};
      this.socket.onerror=()=>this.onState("error");
      this.socket.onclose=()=>{this.subscriptionId=null;this.onState("disconnected");this.schedule();};
    }catch{this.onState("error");this.schedule();}
  }
  setSymbol(symbol:string){if(!symbol||symbol===this.symbol)return;if(this.socket?.readyState===WebSocket.OPEN&&this.subscriptionId)this.socket.send(JSON.stringify({forget:this.subscriptionId}));this.subscriptionId=null;this.symbol=symbol;if(this.socket?.readyState===WebSocket.OPEN)this.request();}
  private request(){if(this.socket?.readyState!==WebSocket.OPEN||!this.symbol)return;this.socket.send(JSON.stringify({ticks_history:this.symbol,count:180,end:"latest",style:"candles",granularity:60,subscribe:1}));}
  private handle(data:Record<string,any>){
    if(data.error){this.onState("error");return;}
    if(typeof data.subscription?.id==="string")this.subscriptionId=data.subscription.id;
    const requested=String(data.echo_req?.ticks_history??data.ohlc?.symbol??this.symbol);
    if(data.msg_type==="history"&&(Array.isArray(data.candles)||Array.isArray(data.history?.candles))){
      const raw=Array.isArray(data.candles)?data.candles:data.history.candles;
      const rows=raw.map((x:any)=>({epoch:Number(x.epoch),open:Number(x.open),high:Number(x.high),low:Number(x.low),close:Number(x.close)})).filter(valid);
      this.onCandles(requested,rows);return;
    }
    if(data.msg_type==="ohlc"&&data.ohlc){
      const x=data.ohlc;const next={epoch:Number(x.open_time??x.epoch),open:Number(x.open),high:Number(x.high),low:Number(x.low),close:Number(x.close)};
      if(!valid(next))return;
      this.onCandles(requested,[next]);
    }
  }
  private send(payload:object){if(this.socket?.readyState===WebSocket.OPEN)this.socket.send(JSON.stringify(payload));}
  private schedule(){if(this.stopped||this.retryTimer!==undefined)return;const delay=Math.min(15000,1000*2**this.retry++);this.retryTimer=window.setTimeout(()=>{this.retryTimer=undefined;this.connect(this.symbol);},delay);}
  disconnect(){this.stopped=true;if(this.retryTimer!==undefined)window.clearTimeout(this.retryTimer);this.retryTimer=undefined;this.socket?.close();this.socket=null;}
}
function valid(c:Candle){return Number.isFinite(c.epoch)&&Number.isFinite(c.open)&&Number.isFinite(c.high)&&Number.isFinite(c.low)&&Number.isFinite(c.close)&&c.high>=Math.max(c.open,c.close)&&c.low<=Math.min(c.open,c.close);}
