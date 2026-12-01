import { ArrowRight, Activity, BarChart3, LockKeyhole, ScanLine } from "lucide-react";
import "./public-landing.css";

type PublicLandingProps = { onLogin: () => void; onSignUp: () => void };

export default function PublicLanding({ onLogin, onSignUp }: PublicLandingProps) {
  return (
    <main className="public-landing">
      <div className="landing-orb landing-orb-one" aria-hidden="true" />
      <div className="landing-orb landing-orb-two" aria-hidden="true" />
      <header className="landing-header">
        <a className="landing-brand" href="#top" aria-label="DMATCH AI home">
          <img src="/brand-mark.svg" alt="" />
          <span><b>DMATCH<span> AI</span></b><small>MARKET INTELLIGENCE</small></span>
        </a>
        <nav className="landing-nav" aria-label="Main navigation">
          <a href="#approach">Approach</a>
          <button className="landing-login" onClick={onLogin}>Log in</button>
          <button className="landing-signup" onClick={onSignUp}>Sign up <ArrowRight size={15} /></button>
        </nav>
      </header>

      <section className="landing-hero" id="top">
        <div className="landing-copy">
          <div className="landing-eyebrow"><span className="landing-live-dot" /> A MORE MEASURED WAY TO OBSERVE</div>
          <h1>See the market<br />with <em>clarity.</em></h1>
          <p className="landing-lede">A focused workspace for observing last-digit behaviour across Deriv synthetic markets—built around live data, clear rules and honest context.</p>
          <div className="landing-actions">
            <button className="landing-primary" onClick={onSignUp}>Create your account <ArrowRight size={17} /></button>
            <button className="landing-secondary" onClick={onLogin}>I already have an account</button>
          </div>
          <p className="landing-note"><LockKeyhole size={14} /> Accounts are stored on this device. Workspace access requires a separate code.</p>
          <div className="landing-proofline"><span>LIVE MARKET OBSERVATION</span><i /> <span>NO PERFORMANCE PROMISES</span></div>
        </div>

        <div className="landing-preview-wrap" aria-label="Illustrative preview of the DMATCH AI observation workspace">
          <div className="landing-preview">
            <div className="preview-top"><div className="preview-brandmark"><Activity size={15} /></div><div><b>DMATCH AI</b><small>MARKET OBSERVATION</small></div><span className="preview-status"><i /> WORKSPACE PREVIEW</span></div>
            <div className="preview-market"><div><small>FOCUS MARKET</small><b>Volatility Index</b></div><span>FEED AFTER SIGN-IN</span></div>
            <div className="preview-chart" aria-hidden="true">
              <div className="chart-guide guide-one" /><div className="chart-guide guide-two" />
              <svg viewBox="0 0 440 142" preserveAspectRatio="none"><path d="M0 104 C24 100 28 73 51 80 S85 112 105 88 S135 48 157 64 S190 103 210 77 S240 47 258 69 S290 101 311 65 S342 34 358 54 S385 89 402 53 S426 39 440 20" /><path className="chart-fill" d="M0 104 C24 100 28 73 51 80 S85 112 105 88 S135 48 157 64 S190 103 210 77 S240 47 258 69 S290 101 311 65 S342 34 358 54 S385 89 402 53 S426 39 440 20 L440 142 L0 142 Z" /></svg>
              <div className="chart-caption">Illustrative interface · live values appear after sign-in</div>
            </div>
            <div className="preview-digits"><div className="digits-heading"><span>LAST-DIGIT FREQUENCY</span><small>Observation view</small></div><div className="digit-row">{[0,1,2,3,4,5,6,7,8,9].map((digit) => <span key={digit} className={digit===7?"digit-highlight":""}>{digit}</span>)}</div><div className="digit-caption"><i /> Rolling samples, not a prediction</div></div>
            <div className="preview-foot"><span><BarChart3 size={14} /> Pattern screening</span><span><ScanLine size={14} /> Transparent criteria</span></div>
          </div>
          <div className="preview-shadow-card" aria-hidden="true" />
        </div>
      </section>

      <section className="landing-method" id="approach">
        <div className="method-intro"><span>THE DMATCH APPROACH</span><h2>Tools for observation.<br /><em>Not promises.</em></h2></div>
        <div className="method-cards">
          <article><span className="method-icon"><Activity size={18} /></span><h3>Live context</h3><p>Review incoming synthetic-index ticks and market details in one focused workspace.</p></article>
          <article><span className="method-icon"><BarChart3 size={18} /></span><h3>Readable patterns</h3><p>Compare digit frequencies and transitions across rolling historical and recent windows.</p></article>
          <article><span className="method-icon"><ScanLine size={18} /></span><h3>Clear boundaries</h3><p>Signals are observations, not executed trades. Model strength is not a win probability.</p></article>
        </div>
      </section>
      <footer className="landing-footer"><span>DMATCH AI <i>·</i> MARKET INTELLIGENCE</span><span>Market observations are not financial advice or guaranteed outcomes.</span><button onClick={onLogin}>Log in <ArrowRight size={13} /></button></footer>
    </main>
  );
}
