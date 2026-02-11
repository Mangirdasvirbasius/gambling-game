import React, { useEffect, useRef, useState } from "react";
import "../slot.css";

const MAX_REELS = 6;

const SYMBOLS = [
  { s: "🍒", v: 8 },
  { s: "🍋", v: 6 },
  { s: "🔔", v: 14 },
  { s: "💎", v: 40 },
  { s: "7️⃣", v: 120 },
  { s: "🍉", v: 5 },
];
const BOMB = "💣";
const BOMB_CHANCE = 0.05; // 5% small chance per spin to place one bomb

function randSym() {
  return SYMBOLS[Math.floor(Math.random() * SYMBOLS.length)].s;
}

function valueOf(sym: string) {
  const f = SYMBOLS.find(x => x.s === sym);
  return f ? f.v : 1;
}

export function SlotMachine() {
  const [reels, setReels] = useState<string[]>([randSym(), randSym(), randSym()]);
  const [spinning, setSpinning] = useState(false);
  const [credits, setCredits] = useState(1000);
  const [bet, setBet] = useState(10);
  const [message, setMessage] = useState("");
  const timers = useRef<number[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const spinIntervalRef = useRef<number | null>(null);
  const reelIntervalsRef = useRef<number[]>([]);
  const [reelSpinning, setReelSpinning] = useState<boolean[]>([]);
  const [extraReelLevel, setExtraReelLevel] = useState(0);
  const [extraReelCost, setExtraReelCost] = useState(500);
  const [bombIndex, setBombIndex] = useState<number | null>(null);
  const [explodedIndex, setExplodedIndex] = useState<number | null>(null);
  const coinAccRef = useRef(0);
  const [coinBurstId, setCoinBurstId] = useState(0);

  // Upgrades
  const [multiplierLevel, setMultiplierLevel] = useState(1);
  const [multiplierCost, setMultiplierCost] = useState(200);
  const [oddsLevel, setOddsLevel] = useState(0);
  const [oddsCost, setOddsCost] = useState(150);

  useEffect(() => () => { timers.current.forEach(t => clearTimeout(t)); }, []);

  function stopAll() {
    timers.current.forEach(t => clearTimeout(t));
    timers.current = [];
    if (spinIntervalRef.current) {
      clearInterval(spinIntervalRef.current);
      spinIntervalRef.current = null;
    }
    reelIntervalsRef.current.forEach(id => clearInterval(id));
    reelIntervalsRef.current = [];
  }

  function spin() {
    if (spinning) return;
    if (credits < bet) { setMessage("Not enough credits"); return; }
    setMessage("");
    setCredits(c => c - bet);
    setSpinning(true);

    // quick flicker by replacing symbols rapidly
    const start = Date.now();
    const duration = 1800; // ms
    // compute final biased symbols now, then spin each reel and stop them staggered
    const p = Math.min(0.6, 0.12 * oddsLevel);
    const reelCount = 3 + extraReelLevel;
    const first = randSym();
    const final: string[] = [first];
    for (let i = 1; i < reelCount; i++) {
      if (Math.random() < p) final.push(first);
      else final.push(randSym());
    }

    // small chance to spawn a bomb on one random reel
    setBombIndex(null);
    if (Math.random() < BOMB_CHANCE) {
      const bombIdx = Math.floor(Math.random() * reelCount);
      final[bombIdx] = BOMB;
      setBombIndex(bombIdx);
    }

    // mark all reels spinning
    setReelSpinning(Array.from({ length: reelCount }, () => true));
    startSpinSound();

    // start per-reel rapid updates
    for (let i = 0; i < reelCount; i++) {
      const id = window.setInterval(() => {
        setReels(prev => {
          const copy = prev.slice();
          copy[i] = randSym();
          return copy;
        });
      }, 80 + Math.floor(Math.random() * 30));
      reelIntervalsRef.current[i] = id as unknown as number;
    }

    // staggered stop timings (ms)
    const base = 1000;
    const gap = 300;
    for (let i = 0; i < reelCount; i++) {
      const t = window.setTimeout(() => {
        // stop reel i
        clearInterval(reelIntervalsRef.current[i]);
        reelIntervalsRef.current[i] = 0;
        setReels(prev => {
          const copy = prev.slice();
          copy[i] = final[i];
          return copy;
        });
        setReelSpinning(prev => {
          const copy = prev.slice();
          copy[i] = false;
          return copy;
        });

        // if this reel had a bomb, mark explosion for visual effect
        if (bombIndex === i) {
          setExplodedIndex(i);
          // clear explosion after animation
          const clearT = window.setTimeout(() => setExplodedIndex(null), 1000);
          timers.current.push(clearT as unknown as number);
        }

        // if last reel just stopped, finalize
        if (i === reelCount - 1) {
          stopSpinSound();
          setSpinning(false);
          settle(final);
        }
      }, base + i * gap);
      timers.current.push(t as unknown as number);
    }
  }

  function settle(final: string[]) {
    const mult = multiplierLevel;
    // if a bomb is present, apply bomb penalty
    if (final.includes(BOMB)) {
      // subtract credits and remove one multiplier level (if possible)
      setCredits(c => Math.max(0, c - 200));
      setMultiplierLevel(l => Math.max(1, l - 1));
      setMessage("Bomb! -200 credits and -1 multiplier");
      playBombSound();
      return;
    }
    // count occurrences
    const freq: Record<string, number> = {};
    for (const s of final) freq[s] = (freq[s] || 0) + 1;
    let maxCount = 0;
    let topSym = final[0];
    for (const k of Object.keys(freq)) {
      if (freq[k] > maxCount) { maxCount = freq[k]; topSym = k; }
    }
    const reelCount = final.length;
    const val = valueOf(topSym);
    // Wins require at least 2 matching symbols
    if (maxCount === reelCount) {
      const win = Math.floor(bet * val * mult * maxCount * 2);
      setCredits(c => c + win);
      setMessage(`JACKPOT! +${win}`);
      playWinSound();
      // coin bursts for every 300 credits won
      coinAccRef.current += win;
      while (coinAccRef.current >= 300) {
        spawnCoinBurst();
        coinAccRef.current -= 300;
      }
    } else if (maxCount >= 2) {
      const win = Math.max(1, Math.floor(bet * val * mult * maxCount));
      setCredits(c => c + win);
      setMessage(`Win +${win}`);
      playWinSound(0.18);
      coinAccRef.current += win;
      while (coinAccRef.current >= 300) {
        spawnCoinBurst();
        coinAccRef.current -= 300;
      }
    } else {
      setMessage("No win");
    }
  }

  function addCredit(amount = 100) {
    setCredits(c => c + amount);
  }

  // Audio helpers
  function ensureAudio() {
    if (!audioCtxRef.current) {
      audioCtxRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
    return audioCtxRef.current;
  }

  function playTick() {
    const ctx = ensureAudio();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "square";
    o.frequency.value = 900 + Math.random() * 300;
    g.gain.value = 0;
    o.connect(g);
    g.connect(ctx.destination);
    const now = ctx.currentTime;
    g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(0.08, now + 0.01);
    g.gain.linearRampToValueAtTime(0.001, now + 0.12);
    o.start(now);
    o.stop(now + 0.14);
  }

  function startSpinSound() {
    const ctx = ensureAudio();
    if (spinIntervalRef.current) return;
    // immediate tick and then intervaled ticks
    playTick();
    const id = window.setInterval(() => playTick(), 110);
    spinIntervalRef.current = id as unknown as number;
  }

  function stopSpinSound() {
    if (spinIntervalRef.current) {
      clearInterval(spinIntervalRef.current);
      spinIntervalRef.current = null;
    }
  }

  function playWinSound(volume = 0.25) {
    const ctx = ensureAudio();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(220, ctx.currentTime);
    o.connect(g);
    g.connect(ctx.destination);
    g.gain.setValueAtTime(0, ctx.currentTime);
    g.gain.linearRampToValueAtTime(volume, ctx.currentTime + 0.01);
    o.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.5);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.7);
    o.start();
    o.stop(ctx.currentTime + 0.8);
  }

  function playBombSound() {
    const ctx = ensureAudio();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "sawtooth";
    o.frequency.setValueAtTime(120, ctx.currentTime);
    o.connect(g);
    g.connect(ctx.destination);
    g.gain.setValueAtTime(0, ctx.currentTime);
    g.gain.linearRampToValueAtTime(0.35, ctx.currentTime + 0.02);
    o.frequency.exponentialRampToValueAtTime(40, ctx.currentTime + 0.5);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.8);
    o.start();
    o.stop(ctx.currentTime + 0.9);
  }

  function playCoinSound() {
    const ctx = ensureAudio();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "triangle";
    o.frequency.setValueAtTime(600, ctx.currentTime);
    o.connect(g);
    g.connect(ctx.destination);
    g.gain.setValueAtTime(0, ctx.currentTime);
    g.gain.linearRampToValueAtTime(0.12, ctx.currentTime + 0.02);
    o.frequency.exponentialRampToValueAtTime(900, ctx.currentTime + 0.35);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);
    o.start();
    o.stop(ctx.currentTime + 0.65);
  }

  function spawnCoinBurst() {
    // trigger CSS animation by bumping id
    setCoinBurstId(id => id + 1);
    playCoinSound();
  }

  function buyMultiplier() {
    if (credits < multiplierCost) { setMessage("Not enough credits to buy multiplier"); return; }
    setCredits(c => c - multiplierCost);
    setMultiplierLevel(l => l + 1);
    setMultiplierCost(c => Math.floor(c * 1.9 + 50));
    setMessage(`Multiplier upgraded to x${multiplierLevel + 1}`);
  }

  function buyOdds() {
    if (credits < oddsCost) { setMessage("Not enough credits to buy odds"); return; }
    setCredits(c => c - oddsCost);
    setOddsLevel(l => l + 1);
    setOddsCost(c => Math.floor(c * 1.8 + 30));
    setMessage(`Odds improved (level ${oddsLevel + 1})`);
  }

  // ensure reels length matches current reel count
  const reelCount = 3 + extraReelLevel;
  useEffect(() => {
    setReels(r => {
      const copy = r.slice();
      while (copy.length < reelCount) copy.push(randSym());
      while (copy.length > reelCount) copy.pop();
      return copy;
    });
    setReelSpinning(Array.from({ length: reelCount }, () => false));
    reelIntervalsRef.current = reelIntervalsRef.current.slice(0, reelCount);
  }, [extraReelLevel]);

  function buyExtraReel() {
    const current = 3 + extraReelLevel;
    if (current >= MAX_REELS) { setMessage("Max reels reached"); return; }
    if (credits < extraReelCost) { setMessage("Not enough credits"); return; }
    setCredits(c => c - extraReelCost);
    setExtraReelLevel(l => l + 1);
    setExtraReelCost(c => Math.floor(c * 2.5 + 200));
    setMessage("Extra reel unlocked!");
  }

  return (
    <div className="slot-root">
      <div className="slot-values" aria-hidden>
        {SYMBOLS.map((it) => (
          <div key={it.s} className="slot-value-row">
            <span className="slot-value-symbol">{it.s}</span>
            <span className="slot-value-amt">{it.v}</span>
          </div>
        ))}
        <div className="slot-value-row slot-value-bomb">
          <span className="slot-value-symbol">{BOMB}</span>
          <span className="slot-value-amt">-200 & -1 x</span>
        </div>
      </div>
      <div className={`coin-layer ${coinBurstId > 0 ? 'active' : ''}`} key={coinBurstId} aria-hidden>
        {Array.from({ length: 12 }).map((_, i) => (
          <div className="coin" style={{ left: `${5 + i * 7}%`, animationDelay: `${i * 80}ms` }} key={i} />
        ))}
      </div>
      <div className="slot-panel">
        <h2 className="slot-title">Retro Slot</h2>
        <div className="slot-reels" aria-hidden={spinning ? "true" : "false"}>
          {reels.map((s, i) => (
            <div key={i} className={`slot-reel ${reelSpinning[i] ? "spinning" : "stopped"} ${explodedIndex === i ? "exploded" : ""}`}>
              <div className="slot-symbol">{s}</div>
            </div>
          ))}
        </div>

        <div className="slot-controls">
          <div className="slot-stats">
            <div>Credits: <strong>{credits}</strong></div>
            <div>Bet: <strong>{bet}</strong></div>
          </div>

          <div className="slot-buttons">
            <button className="slot-btn" onClick={() => setBet(b => Math.max(1, b - 5))} disabled={spinning}>-</button>
            <button className="slot-btn" onClick={() => setBet(b => b + 5)} disabled={spinning}>+</button>
            <button className="slot-spin" onClick={spin} disabled={spinning}>SPIN</button>
            <button className="slot-btn" onClick={() => addCredit(100)} disabled={spinning}>+100</button>
          </div>

          <div className="slot-message">{message}</div>

          <div className="slot-upgrades">
            <h3>Upgrades</h3>
            <div className="upgrade-row">
              <div>
                  <div className="upgrade-name">Multiplier</div>
                  <div className="upgrade-desc">Increases payouts (current x{multiplierLevel})</div>
              </div>
              <div className="upgrade-actions">
                <div className="upgrade-cost">{multiplierCost}</div>
                <button className="slot-btn" onClick={buyMultiplier} disabled={credits < multiplierCost}>Buy</button>
              </div>
            </div>

            <div className="upgrade-row">
              <div>
                <div className="upgrade-name">Lucky Odds</div>
                <div className="upgrade-desc">Small chance to duplicate symbol (level {oddsLevel})</div>
              </div>
              <div className="upgrade-actions">
                <div className="upgrade-cost">{oddsCost}</div>
                <button className="slot-btn" onClick={buyOdds} disabled={credits < oddsCost}>Buy</button>
              </div>
            </div>

            <div className="upgrade-row">
              <div>
                <div className="upgrade-name">Extra Reel</div>
                <div className="upgrade-desc">Adds one more reel to the machine (current {3 + extraReelLevel}/{MAX_REELS})</div>
              </div>
              <div className="upgrade-actions">
                <div className="upgrade-cost">{extraReelCost}</div>
                <button className="slot-btn" onClick={buyExtraReel} disabled={credits < extraReelCost || (3 + extraReelLevel) >= MAX_REELS}>Buy</button>
              </div>
            </div>
          </div>
        </div>
          
          <div className="slot-odds" aria-hidden>
            <h4>Odds & Payouts</h4>
            {(() => {
              const N = SYMBOLS.length;
              const p = Math.min(0.6, 0.12 * oddsLevel);
              const q = p + (1 - p) / N; // prob a reel equals first
              const R = reelCount;
              const comb = (n: number, k: number) => {
                if (k < 0 || k > n) return 0;
                let res = 1;
                for (let i = 1; i <= k; i++) res = res * (n - (k - i)) / i;
                return Math.round(res);
              };
              const avgV = Math.floor(SYMBOLS.reduce((s, x) => s + x.v, 0) / N);
              const rows = [] as JSX.Element[];
              for (let k = 1; k <= R; k++) {
                // prob exactly k reels equal the first: 1 + Binomial(R-1, q)
                const pk = comb(R - 1, k - 1) * Math.pow(q, k - 1) * Math.pow(1 - q, R - k);
                let payoutText = "-";
                if (k >= 2) {
                  let payout = Math.floor(bet * avgV * multiplierLevel * k);
                  if (k === R) payout = Math.floor(payout * 2);
                  payoutText = `+${payout}`;
                }
                rows.push(
                  <div className="odds-row" key={k}>
                    <span>{k}x match</span>
                    <span>{(pk * 100).toFixed(2)}%</span>
                    <span>{payoutText}</span>
                  </div>
                );
              }
              return <div>{rows}</div>;
            })()}
          </div>
      </div>
    </div>
  );
}

export default SlotMachine;
