import { useEffect, useState } from "react";
import { Activity, ArrowUpRight, Clock3 } from "lucide-react";
import type { Signal } from "../types";
import "./SignalEntryCountdown.css";

type Props = { signal: Signal | null };

export default function SignalEntryCountdown({ signal }: Props) {
  const [remaining, setRemaining] = useState(5);

  useEffect(() => {
    if (!signal) return;
    setRemaining(5);
    const startedAt = Date.now();
    const timer = window.setInterval(() => {
      const elapsed = Math.floor((Date.now() - startedAt) / 1000);
      setRemaining(Math.max(0, 5 - elapsed));
    }, 100);
    return () => window.clearInterval(timer);
  }, [signal?.id]);

  if (!signal) return null;

  return (
    <section className="dmatch-entry-countdown" aria-live="polite" aria-label="Signal entry countdown">
      <div className="entry-countdown-main">
        <span className="entry-countdown-kicker"><Activity size={14} /> QUALIFIED MATCHES OBSERVATION</span>
        <strong className="entry-countdown-title">{signal.symbol} <span>·</span> MATCH {signal.digit}</strong>
        <p>{signal.reason}</p>
        <small>Reference quote {signal.reference} · screening score {signal.confidence}/100</small>
      </div>
      <div className="entry-countdown-clock">
        <span>{remaining > 0 ? "ENTRY IN" : "REVIEW NOW"}</span>
        <strong>{remaining > 0 ? remaining : "—"}</strong>
        <small>{remaining > 0 ? "SECONDS" : "WINDOW REACHED"}</small>
      </div>
      <div className="entry-countdown-foot">
        <Clock3 size={13} />
        <span>{remaining > 0 ? "Allow the entry timer to complete before reviewing the setup." : "Countdown complete. Recheck the latest live quote before making any decision."}</span>
        <ArrowUpRight size={14} />
      </div>
      <p className="entry-countdown-disclaimer">A statistical observation, not a guaranteed prediction or an order. No trade is placed by this countdown.</p>
    </section>
  );
}
