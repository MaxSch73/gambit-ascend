// Glicko-2 (Glickman, 2013): Wertung, Unsicherheit (RD) und Volatilität nach Partien.
// Rein: kein DOM, kein Zufall, keine Uhrzeit. Die Edge Function kopiert diese Datei (scripts/sync-functions.ts).

export interface Glicko { rating: number; rd: number; vol: number; games: number }
export interface Result { rating: number; rd: number; /** 1 Sieg, 0,5 Remis, 0 Niederlage */ score: number }

export const START_RATING = 1200;
export const START_VOL = 0.06;
export const NEW_RD = 350;
export const SETTLED_RD = 100; // unter PROVISIONAL_RD, damit Bestandsspieler mit vielen Partien nicht vorläufig sind
export const SETTLED_GAMES = 20;
/** Ab dieser RD (nicht darüber) gilt eine Wertung als sicher; sonst vorläufig („?“, nicht in der Rangliste). */
export const PROVISIONAL_RD = 110;

const TAU = 0.5; // Systemkonstante, Glickman empfiehlt 0,3 bis 1,2
const Q = 173.7178; // 400 / ln 10

/** Start-RD nach Partienzahl: 350 neu, linear bis 100 ab 20 Partien (für Übernahme alter Elo-Werte). */
export const startRd = (games: number) => NEW_RD - (NEW_RD - SETTLED_RD) * Math.min(Math.max(games, 0), SETTLED_GAMES) / SETTLED_GAMES;

export const isProvisional = (p: Glicko) => p.rd > PROVISIONAL_RD;

export const fromLegacy = (o: { rating: number; games: number }): Glicko => ({ rating: o.rating, rd: startRd(o.games), vol: START_VOL, games: o.games });

export const newPlayer = (): Glicko => fromLegacy({ rating: START_RATING, games: 0 });

const g = (phi: number) => 1 / Math.sqrt(1 + 3 * phi * phi / Math.PI ** 2);
const E = (mu: number, muJ: number, phiJ: number) => 1 / (1 + Math.exp(-g(phiJ) * (mu - muJ)));

/** Wertungsperiode mit den Ergebnissen `rs` (z. B. eine Partie). Ungerundet; Anzeige rundet. */
export function update(p: Glicko, rs: Result[]): Glicko {
  const mu = (p.rating - 1500) / Q, phi = p.rd / Q;
  if (!rs.length) return { ...p, rd: Math.sqrt(phi * phi + p.vol * p.vol) * Q };
  let vInv = 0, dSum = 0;
  for (const r of rs) {
    const muJ = (r.rating - 1500) / Q, phiJ = r.rd / Q, gj = g(phiJ), e = E(mu, muJ, phiJ);
    vInv += gj * gj * e * (1 - e);
    dSum += gj * (r.score - e);
  }
  const v = 1 / vInv, delta = v * dSum;
  // neue Volatilität (Illinois-Verfahren)
  const a = Math.log(p.vol * p.vol);
  const f = (x: number) => {
    const ex = Math.exp(x), d = phi * phi + v + ex;
    return ex * (delta * delta - phi * phi - v - ex) / (2 * d * d) - (x - a) / (TAU * TAU);
  };
  let A = a, B: number;
  if (delta * delta > phi * phi + v) B = Math.log(delta * delta - phi * phi - v);
  else { let k = 1; while (f(a - k * TAU) < 0) k++; B = a - k * TAU; }
  let fA = f(A), fB = f(B);
  while (Math.abs(B - A) > 1e-6) {
    const C = A + (A - B) * fA / (fB - fA), fC = f(C);
    if (fC * fB <= 0) { A = B; fA = fB; } else fA /= 2;
    B = C; fB = fC;
  }
  const vol = Math.exp(A / 2);
  const phiStar = Math.sqrt(phi * phi + vol * vol);
  const phi2 = 1 / Math.sqrt(1 / (phiStar * phiStar) + 1 / v);
  const mu2 = mu + phi2 * phi2 * dSum;
  return { rating: mu2 * Q + 1500, rd: phi2 * Q, vol, games: p.games + rs.length };
}

/** Gewertete Partie: neue Werte beider Seiten, jede rechnet gegen die Werte des Gegners vor der Partie. */
export function rateGame(w: Glicko, b: Glicko, res: 'w' | 'b' | 'd'): { w: Glicko; b: Glicko } {
  const sw = res === 'w' ? 1 : res === 'b' ? 0 : 0.5;
  return {
    w: update(w, [{ rating: b.rating, rd: b.rd, score: sw }]),
    b: update(b, [{ rating: w.rating, rd: w.rd, score: 1 - sw }]),
  };
}
