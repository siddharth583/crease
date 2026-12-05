import { appIconSvg } from './mark.ts';
import { teamLogoSvg } from './teamLogos.ts';
import { dismissal, matchState, oversText, playerName, type InningsState, type MatchState } from './engine.ts';
import { careerStats, playerOfTheMatch, seriesState } from './stats.ts';
import type { Match } from './types.ts';
import { photoFor, type Photos } from './photos.ts';

// A printable match report, like a matchday programme: a black scoreboard cover with both totals, the
// highlights on cards, the run race, then each innings as a clean scorecard on white. Turned into a PDF on
// the phone, or made into a PDF file in the browser.

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const sr = (r: number, b: number) => (b ? ((r * 100) / b).toFixed(1) : '–');
const econ = (r: number, b: number) => (b ? ((r * 6) / b).toFixed(2) : '–');
const rate = (r: number, b: number) => (b ? ((r * 6) / b).toFixed(2) : '0.00');

/** The innings that were actually played, with their label. */
function playedInnings(match: Match, state: MatchState) {
  return state.innings
    .map((s, i) => ({ s, i, label: i >= 2 ? 'Super over' : i === 0 ? '1st innings' : '2nd innings' }))
    .filter(({ i }) => match.innings[i]?.events.length > 0);
}

/** A side's own colour: the club's two sides wear their themes, any other side a steady colour from its name. */
const OWN: Record<string, { ink: string; deep: string }> = {
  'copan strikers': { ink: '#4FB8F0', deep: '#0B6FA8' },
  'copan royals': { ink: '#A98BFF', deep: '#6440D0' },
};
const hash = (t: string) => [...t].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
function sideColour(name: string) {
  const own = OWN[name.trim().toLowerCase()];
  if (own) return own;
  const h = hash(name.trim().toLowerCase()) % 360;
  return { ink: `hsl(${h},78%,58%)`, deep: `hsl(${(h + 24) % 360},62%,34%)` };
}
const initialsOf = (name: string) => {
  const w = name.trim().split(/\s+/).filter(Boolean);
  return (w.length === 1 ? w[0].slice(0, 2) : (w[0]?.[0] ?? '') + (w[w.length - 1]?.[0] ?? '')).toUpperCase() || '?';
};

/** A side's badge: its own logo where it has one, else a shield in its colour with its initials. */
let crestN = 0;
function crest(name: string, size: number) {
  const id = `rc${crestN++}`;
  const logo = teamLogoSvg(name, size, id);
  if (logo) return `<span class="crest" style="width:${size}px;height:${size}px">${logo}</span>`;
  const c = sideColour(name);
  return `<span class="crest" style="width:${size}px;height:${size}px"><svg width="${size}" height="${size}" viewBox="0 0 100 100"><defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c.ink}"/><stop offset="1" stop-color="${c.deep}"/></linearGradient></defs><path d="M50 4 L90 17 V49 C90 75 71 91 50 97 C29 91 10 75 10 49 V17 Z" fill="url(#${id})"/><text x="50" y="62" text-anchor="middle" font-family="Bricolage Grotesque, Inter, sans-serif" font-weight="800" font-size="34" fill="#0A0D06">${esc(initialsOf(name))}</text></svg></span>`;
}

/** Dot balls a bowler bowled: fair deliveries nothing came off. */
function dotsBy(s: InningsState, id: string) {
  return s.log.filter((d) => d.bowler === id && d.total === 0 && !d.ball.extra).length;
}

/** The match in numbers, both innings together. */
function matchNumbers(state: MatchState) {
  const main = state.innings.slice(0, 2).filter((s) => s.legalBalls > 0);
  const fours = main.reduce((n, s) => n + s.batters.reduce((m, b) => m + b.fours, 0), 0);
  const sixes = main.reduce((n, s) => n + s.batters.reduce((m, b) => m + b.sixes, 0), 0);
  const balls = main.reduce((n, s) => n + s.legalBalls, 0);
  const dots = main.reduce((n, s) => n + s.log.filter((d) => d.total === 0 && !d.ball.extra).length, 0);
  const extras = main.reduce((n, s) => n + s.extras.wide + s.extras.noball + s.extras.bye + s.extras.legbye + s.extras.penalty, 0);
  const runs = main.reduce((n, s) => n + s.runs, 0);
  const bigOver = main
    .flatMap((s) => s.overTotals.map((o, i) => ({ runs: o.runs, over: i + 1, team: s.battingTeam.name })))
    .sort((a, b) => b.runs - a.runs)[0];
  return { fours, sixes, balls, dots, extras, runs, bigOver };
}

/** The highlights: Man of the Match on a brass plaque, then the best with bat and ball, the best stand and the numbers. */
function highlights(match: Match, state: MatchState) {
  const main = state.innings.slice(0, 2);
  const bat = main
    .flatMap((s) => s.batters.map((b) => ({ ...b, team: s.battingTeam.name })))
    .sort((a, b) => b.runs - a.runs || a.balls - b.balls)[0];
  const bowl = main
    .flatMap((s) => s.bowlers.map((b) => ({ ...b, team: s.bowlingTeam.name })))
    .filter((b) => b.balls)
    .sort((a, b) => b.wickets - a.wickets || a.runs - b.runs)[0];
  const stand = main
    .flatMap((s) => s.partnerships.map((p) => ({ ...p, team: s.battingTeam.name })))
    .sort((a, b) => b.runs - a.runs)[0];
  const n = matchNumbers(state);
  const potm = playerOfTheMatch(match);
  const tiles: string[] = [];
  if (bat && bat.balls)
    tiles.push(`<div class="hl"><div class="hl-k">Top score</div><div class="hl-n">${bat.runs}${bat.out || bat.retired ? '' : '*'}<small> (${bat.balls})</small></div><div class="hl-s">${esc(playerName(match, bat.id))} · ${esc(bat.team)}</div></div>`);
  if (bowl)
    tiles.push(`<div class="hl"><div class="hl-k">Best bowling</div><div class="hl-n">${bowl.wickets}/${bowl.runs}<small> (${oversText(bowl.balls)})</small></div><div class="hl-s">${esc(playerName(match, bowl.id))} · ${esc(bowl.team)}</div></div>`);
  if (stand && stand.runs)
    tiles.push(`<div class="hl"><div class="hl-k">Best stand</div><div class="hl-n">${stand.runs}<small> (${stand.balls})</small></div><div class="hl-s">${stand.batters.filter(Boolean).map((id) => esc(playerName(match, id!))).join(' &amp; ')}</div></div>`);
  const mom = potm
    ? `<div class="mom"><div class="mom-face">${face(potm.name, 'big')}<span class="mom-medal">★</span></div><div class="mom-body"><div class="mom-k">✦ Man of the match ✦</div><div class="mom-name">${esc(potm.name)}</div><div class="mom-team">${crest(potm.team, 14)}${esc(potm.team)}</div><div class="mom-s">${esc(potm.summary)}</div></div></div>`
    : '';
  const numbers = [
    ['Runs', n.runs],
    ['Fours', n.fours],
    ['Sixes', n.sixes],
    ['Dot balls', n.balls ? `${Math.round((n.dots / n.balls) * 100)}%` : '–'],
    ['Extras', n.extras],
    ['Biggest over', n.bigOver && n.bigOver.runs ? `${n.bigOver.runs}<small> · ov ${n.bigOver.over}</small>` : '–'],
  ]
    .map(([k, v]) => `<div class="num"><div class="num-v">${v}</div><div class="num-k">${k}</div></div>`)
    .join('');
  return `<section class="hls">${mom}<div class="hl-row">${tiles.join('')}</div></section><section class="nums">${numbers}</section>`;
}

/** Both innings' running totals over by over, wickets marked: who was ahead, and when. */
function runRace(state: MatchState, dark = false) {
  const lines = state.innings.slice(0, 2).filter((s) => s.legalBalls > 0);
  if (!lines.length) return '';
  const W = 720;
  const H = dark ? 150 : 140;
  const L = 34;
  const B = 24;
  const overs = Math.max(...lines.map((s) => s.maxBalls / 6));
  const peak = Math.max(10, ...lines.map((s) => s.runs), state.innings[1].target ?? 0);
  const step = peak > 120 ? 40 : peak > 60 ? 20 : 10;
  const top = Math.ceil(peak / step) * step;
  const x = (o: number) => L + (o / overs) * (W - L - 10);
  const y = (r: number) => H - B - (r / top) * (H - B - 10);
  const grid = Array.from({ length: top / step + 1 }, (_, i) => i * step)
    .map((v) => `<line x1="${L}" x2="${W - 10}" y1="${y(v)}" y2="${y(v)}" class="${v ? 'g' : 'g0'}"/><text x="${L - 8}" y="${y(v) + 3}" class="ax" text-anchor="end">${v}</text>`)
    .join('');
  const ticks = Array.from({ length: overs + 1 }, (_, o) => o)
    .filter((o) => overs <= 12 || o % 2 === 0)
    .map((o) => `<text x="${x(o)}" y="${H - 6}" class="ax" text-anchor="middle">${o}</text>`)
    .join('');
  const target = state.innings[1].target;
  const targetLine = target ? `<line x1="${L}" x2="${W - 10}" y1="${y(target)}" y2="${y(target)}" class="tg"/><text x="${W - 12}" y="${y(target) - 4}" class="ax tgt" text-anchor="end">target ${target}</text>` : '';
  const paths = lines
    .map((s) => {
      const tint = sideColour(s.battingTeam.name).ink;
      let total = 0;
      const pts: [number, number][] = [[x(0), y(0)]];
      const dots: string[] = [];
      const done = Math.ceil(s.legalBalls / 6);
      s.overTotals.slice(0, done).forEach((o, k) => {
        total += o.runs;
        const ox = k + 1 === done && s.legalBalls % 6 ? k + (s.legalBalls % 6) / 6 : k + 1;
        pts.push([x(ox), y(total)]);
        for (let w = 0; w < o.wickets; w++) dots.push(`<circle cx="${x(ox)}" cy="${y(total) - w * 7}" r="3.6" class="wk"/>`);
      });
      const d = pts.map((p, k) => `${k ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
      return `<path d="${d}" fill="none" stroke="${tint}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>${dots.join('')}`;
    })
    .join('');
  const legend = lines
    .map((s) => `<span class="lg"><i style="background:${sideColour(s.battingTeam.name).ink}"></i>${esc(s.battingTeam.name)} ${s.runs}/${s.wickets}</span>`)
    .join('');
  return `<section class="race${dark ? ' dark' : ''}">
    <div class="race-head"><div class="label">Run race · runs by over</div><div class="legend">${legend}<span class="lg"><i class="dot"></i>Wicket</span></div></div>
    <svg viewBox="0 0 ${W} ${H}" width="100%" preserveAspectRatio="xMidYMid meet">${grid}${targetLine}${ticks}${paths}</svg>
  </section>`;
}

/** Each partnership as a split bar, each batter's runs inside their own colour, as long as it is next to the best. */
function partnerships(match: Match, s: InningsState) {
  const list = s.partnerships.filter((p) => p.runs || p.balls);
  if (!list.length) return '';
  const most = Math.max(1, ...list.map((p) => p.runs));
  const bestAt = list.reduce((a, p, i) => (p.runs > list[a].runs ? i : a), 0);
  const rows = list
    .map((p, i) => {
      const ids = p.batters.filter((id): id is string => Boolean(id));
      const mine = ids.map((id, k) => ({ id, runs: p.by[id] ?? 0, cls: k ? 'b' : 'a' }));
      const extras = Math.max(0, p.runs - mine.reduce((n, x) => n + x.runs, 0));
      const segs = [...mine.map((x) => ({ runs: x.runs, cls: x.cls, label: String(x.runs) })), { runs: extras, cls: 'x', label: `+${extras}` }].filter((x) => x.runs > 0);
      const share = p.runs ? Math.max(0.3, p.runs / most) : 1;
      const unbroken = i >= s.wickets;
      const best = i === bestAt && p.runs > 0 && list.length > 1;
      return `<div class="ps">
        <div class="ps-top"><span class="ps-w${best ? ' best' : ''}">${best ? '★ ' : ''}${ordinal(i + 1)} wkt</span>${unbroken ? '<span class="ps-un">Unbroken</span>' : ''}<span class="ps-r">${p.runs}<small> off ${p.balls}</small></span></div>
        <div class="ps-track"><div class="ps-bar" style="width:${(share * 100).toFixed(1)}%">${segs.length ? segs.map((x) => `<span class="seg ${x.cls}" style="flex:${x.runs}">${x.label}</span>`).join('') : '<span class="seg z">no runs</span>'}</div></div>
        <div class="ps-names">${mine.map((x) => `<span>${esc(playerName(match, x.id))}</span>`).join('')}</div>
      </div>`;
    })
    .join('');
  return `<div class="box"><div class="label">Partnerships</div><div class="pss">${rows}</div></div>`;
}

/** Every over as a scorebook line: who bowled it, each ball as a chip, and the over's runs. */
function overByOver(match: Match, s: InningsState) {
  const rows = s.overs
    .map((balls, i) => {
      if (!balls.length) return '';
      const t = s.overTotals[i];
      const who = (s.overBowlers[i] ?? []).map((id) => esc(playerName(match, id))).join(' → ');
      return `<div class="ob"><span class="ob-n">${i + 1}</span><span class="ob-who">${who}</span><span class="ob-balls">${balls.map((b) => `<i class="bc ${b.tone}">${esc(b.label)}</i>`).join('')}</span><span class="ob-r">${t?.runs ?? 0}${t?.wickets ? `<em>/${t.wickets}</em>` : ''}</span></div>`;
    })
    .join('');
  return rows ? `<div class="box"><div class="label">Over by over</div><div class="obs">${rows}</div></div>` : '';
}

const ordinal = (n: number) => `${n}${['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : Math.min(n % 10, 4) % 4] ?? 'th'}`;

function inningsHtml(match: Match, s: InningsState, label: string, newPage: boolean) {
  const extras = s.extras.wide + s.extras.noball + s.extras.bye + s.extras.legbye + s.extras.penalty;
  const atCrease = [s.striker, s.nonStriker];
  const yetToBat = s.battingTeam.players.filter((p) => !s.batters.some((b) => b.id === p.id));
  const topRuns = Math.max(1, ...s.batters.map((b) => b.runs));
  const tint = sideColour(s.battingTeam.name);

  const batting = s.batters
    .map((b) => {
      const notOut = !b.out && !b.retired && atCrease.includes(b.id);
      const marks = `${match.captains?.[s.battingTeam.id] === b.id ? '<span class="mark">c</span>' : ''}${match.keepers?.[s.battingTeam.id] === b.id ? '<span class="mark">wk</span>' : ''}`;
      return `<tr${b.runs === topRuns && b.runs > 0 ? ' class="top"' : ''}>
        <td class="name"><div class="who">${face(playerName(match, b.id))}<span class="nm">${esc(playerName(match, b.id))}${notOut ? '<span class="no">*</span>' : ''}</span>${marks}</div></td>
        <td class="out${notOut ? ' live' : ''}">${esc(dismissal(match, b))}</td>
        <td class="runs"><b>${b.runs}</b></td><td>${b.balls}</td><td>${b.fours}</td><td>${b.sixes}</td><td class="dim">${sr(b.runs, b.balls)}</td>
      </tr>`;
    })
    .join('');

  const bowling = s.bowlers
    .filter((b) => b.balls || b.runs)
    .map(
      (b) => `<tr>
        <td class="name"><div class="who">${face(playerName(match, b.id))}<span class="nm">${esc(playerName(match, b.id))}</span></div></td>
        <td>${oversText(b.balls)}</td><td>${b.maidens}</td><td>${dotsBy(s, b.id)}</td><td>${b.runs}</td><td><span class="wkts${b.wickets >= 2 ? ' hot' : b.wickets ? '' : ' zero'}">${b.wickets}</span></td><td class="dim">${b.wides + b.noballs ? `${b.wides}/${b.noballs}` : '–'}</td><td class="dim">${econ(b.runs, b.balls)}</td>
      </tr>`,
    )
    .join('');

  const fow = s.fallOfWickets.map((f) => `<span class="fw"><b>${f.runs}-${f.wicket}</b> ${esc(playerName(match, f.player))} <em>${f.over}</em></span>`).join('');

  return `<section class="innings${newPage ? ' new-page' : ''}">
    <div class="inn-head" style="--tint:${tint.ink};--deep:${tint.deep}">
      ${crest(s.battingTeam.name, 40)}
      <div class="inn-name"><div class="eyebrow">${label}</div><div class="team">${esc(s.battingTeam.name)}</div></div>
      <div class="inn-total"><div class="total">${s.runs}<span>/${s.wickets}</span></div><div class="inn-meta">${oversText(s.legalBalls)} ov · RR ${rate(s.runs, s.legalBalls)}${s.target ? ` · target ${s.target}` : ''}</div></div>
    </div>
    <div class="sheet">
      <table class="bat">
        <thead><tr><th class="name">Batter</th><th class="out"></th><th class="runs">R</th><th>B</th><th>4s</th><th>6s</th><th>SR</th></tr></thead>
        <tbody>${batting}
          <tr class="foot"><td class="name">Extras</td><td class="out">wd ${s.extras.wide} · nb ${s.extras.noball} · b ${s.extras.bye} · lb ${s.extras.legbye}${s.extras.penalty ? ` · pen ${s.extras.penalty}` : ''}</td><td class="runs"><b>${extras}</b></td><td colspan="4"></td></tr>
          <tr class="foot sum"><td class="name">Total</td><td class="out">${oversText(s.legalBalls)} overs · RR ${rate(s.runs, s.legalBalls)}</td><td class="runs"><b>${s.runs}/${s.wickets}</b></td><td colspan="4"></td></tr>
        </tbody>
      </table>
      ${yetToBat.length ? `<div class="yet"><span class="label">Did not bat</span> ${yetToBat.map((p) => esc(p.name)).join(' · ')}</div>` : ''}
      ${fow ? `<div class="fow"><span class="label">Fall of wickets</span><div class="fws">${fow}</div></div>` : ''}
    </div>
    <div class="sheet">
      <table class="bowl">
        <thead><tr><th class="name">Bowling · ${esc(s.bowlingTeam.name)}</th><th>O</th><th>M</th><th>Dots</th><th>R</th><th>W</th><th>Wd/Nb</th><th>Econ</th></tr></thead>
        <tbody>${bowling || '<tr><td class="name dim" colspan="8">No overs bowled</td></tr>'}</tbody>
      </table>
    </div>
    <div class="pair">${partnerships(match, s)}${overByOver(match, s)}</div>
  </section>`;
}

function matchHtml(match: Match, all: Match[]) {
  const state = matchState(match);
  const series = match.series ? seriesState(all.filter((m) => m.series?.id === match.series!.id)) : null;
  const date = new Date(match.createdAt).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const toss = match.teams.find((t) => t.id === match.toss.winner)?.name ?? '';
  const played = playedInnings(match, state);
  const sides = match.teams.map((t) => {
    const s = state.innings.slice(0, 2).find((x) => x.battingTeam.id === t.id && x.legalBalls + x.runs > 0);
    return { t, s, won: state.winner === t.id };
  });
  const scoreboard = sides
    .map(
      ({ t, s, won }, i) => `<div class="side${won ? ' won' : ''}${state.winner && !won ? ' lost' : ''}${i ? ' right' : ''}">
        ${crest(t.name, 56)}
        <div class="side-name">${esc(t.name)}${won ? '<span class="win">Won</span>' : ''}</div>
        <div class="side-score">${s ? `${s.runs}<span>/${s.wickets}</span>` : '–'}</div>
        <div class="side-ov">${s ? `${oversText(s.legalBalls)} overs · RR ${rate(s.runs, s.legalBalls)}` : 'Yet to bat'}</div>
      </div>`,
    )
    .join('<div class="vs">v</div>');

  return `<article class="match">
    <section class="cover">
      <div class="cover-top">
        <div class="brand"><span class="logo">${appIconSvg(24, { id: 'hm' })}</span>Crease</div>
        <div class="cover-date">${esc(date)}</div>
      </div>
      <div class="series">${series ? `${esc(series.name)} · Match ${match.series!.number} of ${series.of} · ${esc(series.status)}` : 'Match report'}</div>
      <div class="board">${scoreboard}</div>
      <div class="result${state.result ? '' : ' live'}">${esc(state.result ?? 'Match in progress')}</div>
      <div class="toss">${esc(toss)} won the toss and chose to ${match.toss.choice} · ${match.rules.overs} overs · ${match.rules.playersPerSide} a side</div>
    </section>
    ${highlights(match, state)}
    ${played.map(({ s, i, label }) => inningsHtml(match, s, label, i === 1)).join('')}
    ${runRace(state)}
    <footer><span class="logo sm">${appIconSvg(15, { id: 'fm' })}</span> Scored ball by ball with Crease</footer>
  </article>`;
}

/** The match report's own look, on top of the shared report styles: a green Pavilion cover, brass honours, tidy sheets. */
const MATCH_STYLE = `<style>
  :root { --pitch: #0D2418; --pitch2: #17402B; --brass: #C9A24E; --brass-hi: #F6DFA6; --ivory: #F4F1E6; --cyan: #1B9AC9; --violet: #6E56F0; }
  .cover { position: relative; overflow: hidden; border-radius: 18px; padding: 16px 22px 16px; color: var(--ivory);
    background: linear-gradient(160deg, var(--pitch2), var(--pitch) 55%, #07120C);
    background-image: repeating-linear-gradient(90deg, rgba(255,255,255,.035) 0 46px, transparent 46px 92px), radial-gradient(120% 80% at 50% -10%, rgba(246,223,166,.18), transparent 60%), linear-gradient(160deg, var(--pitch2), var(--pitch) 55%, #07120C); }
  .cover-top { display: flex; align-items: center; justify-content: space-between; }
  .brand { display: flex; align-items: center; gap: 2px; font-weight: 800; font-size: 17px; }
  .cover-date { font-size: 10px; color: rgba(244,241,230,.62); font-weight: 500; }
  .cover .series { color: var(--brass-hi); margin-top: 12px; }
  .board { display: flex; align-items: flex-start; gap: 14px; margin-top: 10px; }
  .side { flex: 1; display: flex; flex-direction: column; align-items: flex-start; gap: 3px; }
  .side.right { align-items: flex-end; text-align: right; }
  .crest { display: inline-flex; flex: none; }
  .crest svg { display: block; width: 100%; height: 100%; }
  .side-name { font-weight: 800; font-size: 18px; color: rgba(244,241,230,.85); display: flex; align-items: center; gap: 7px; margin-top: 4px; }
  .win { font-family: Inter, sans-serif; font-size: 8px; font-weight: 800; letter-spacing: 1.2px; text-transform: uppercase; background: var(--volt); color: #0A0A0A; border-radius: 99px; padding: 2px 7px; }
  .side-score { font-weight: 800; font-size: 50px; line-height: .95; letter-spacing: -1px; color: var(--ivory); }
  .side-score span { color: rgba(244,241,230,.45); font-size: 28px; }
  .side.won .side-score { color: var(--volt); }
  .side-ov { font-size: 10px; color: rgba(244,241,230,.62); }
  .vs { font-family: 'Bricolage Grotesque', Inter, sans-serif; font-weight: 800; font-size: 14px; color: var(--brass-hi); width: 30px; height: 30px; border-radius: 50%; border: 1.5px solid var(--brass); display: block; text-align: center; line-height: 27px; margin-top: 70px; flex: none; }
  .result { display: inline-block; margin-top: 12px; color: #1F1604; background: linear-gradient(180deg, var(--brass-hi), var(--brass)); font-weight: 800; font-size: 17px; padding: 5px 14px 4px; border-radius: 99px; }
  .result.live { background: var(--red); color: #fff; }
  .toss { margin-top: 8px; font-size: 10px; color: rgba(244,241,230,.62); }

  .hls { display: grid; grid-template-columns: minmax(0, 1.25fr) minmax(0, 2fr); gap: 8px; margin-top: 10px; break-inside: avoid; }
  .mom { display: flex; align-items: center; gap: 12px; padding: 12px 14px; border-radius: 16px; border: 1.5px solid var(--brass); background: linear-gradient(160deg, #FFF8E6, #F7ECCE); }
  .mom-face { position: relative; flex: none; }
  .mom-medal { position: absolute; right: -4px; bottom: -2px; width: 20px; height: 20px; border-radius: 50%; background: var(--brass); color: #1F1604; font-size: 11px; display: flex; align-items: center; justify-content: center; border: 2px solid #FFF8E6; }
  .mom-k { font-size: 8px; font-weight: 800; letter-spacing: 1.6px; text-transform: uppercase; color: #8A6A20; }
  .mom-name { font-family: 'Bricolage Grotesque', Inter, sans-serif; font-weight: 800; font-size: 19px; line-height: 1.05; margin-top: 3px; }
  .mom-team { display: flex; align-items: center; gap: 5px; font-size: 9.5px; color: var(--muted); margin-top: 3px; font-weight: 600; }
  .mom-s { font-size: 10px; color: #4A3A12; margin-top: 4px; font-weight: 600; }
  .hl-row { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; min-width: 0; }
  .hl, .mom { min-width: 0; }
  .hl { background: var(--soft); border-radius: 14px; padding: 10px 12px; }
  .hl-k { font-size: 8px; font-weight: 700; letter-spacing: 1.3px; text-transform: uppercase; color: var(--muted); }
  .hl-n { font-family: 'Bricolage Grotesque', Inter, sans-serif; font-weight: 800; font-size: 24px; line-height: 1; margin-top: 6px; }
  .hl-n small { font-size: 12px; color: var(--muted); font-weight: 700; }
  .hl-s { font-size: 9.5px; color: var(--muted); margin-top: 4px; }
  .nums { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); margin-top: 8px; border: 1px solid var(--line); border-radius: 14px; break-inside: avoid; }
  .num { padding: 8px 10px; text-align: center; }
  .num + .num { border-left: 1px solid var(--line); }
  .num-v { font-family: 'Bricolage Grotesque', Inter, sans-serif; font-weight: 800; font-size: 18px; line-height: 1.1; }
  .num-v small { font-size: 9px; color: var(--muted); font-family: Inter, sans-serif; font-weight: 600; }
  .num-k { font-size: 8px; font-weight: 700; letter-spacing: 1.1px; text-transform: uppercase; color: var(--muted); margin-top: 2px; }

  .race { margin-top: 10px; border: 1px solid var(--line); border-radius: 14px; padding: 10px 14px 6px; break-inside: avoid; }
  .race-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 2px; }
  .race svg { display: block; }
  .race .g { stroke: #EEF0EA; stroke-width: 1; }
  .race .g0 { stroke: #CFD2CA; stroke-width: 1; }
  .race .tg { stroke: var(--brass); stroke-width: 1.2; stroke-dasharray: 5 4; }
  .race .ax { font-size: 9px; fill: var(--faint); font-family: Inter, sans-serif; }
  .race .tgt { fill: #8A6A20; font-weight: 700; }
  .race .wk { fill: var(--red); stroke: #fff; stroke-width: 1.5; }

  .innings { margin-top: 14px; }
  .innings.new-page { break-before: page; margin-top: 0; }
  .inn-head { display: flex; align-items: center; gap: 12px; padding: 10px 14px; border-radius: 16px; background: linear-gradient(120deg, var(--pitch2), var(--pitch)); color: var(--ivory); break-after: avoid; }
  .inn-name { flex: 1; }
  .inn-head .eyebrow { color: rgba(244,241,230,.62); display: inline-flex; align-items: center; gap: 6px; }
  .inn-head .eyebrow::before { content: ''; width: 14px; height: 4px; border-radius: 2px; background: var(--tint); }
  .team { font-weight: 800; font-size: 24px; line-height: 1; margin-top: 3px; color: var(--ivory); }
  .total { font-weight: 800; font-size: 34px; line-height: .95; color: var(--ivory); }
  .total span { color: rgba(244,241,230,.45); font-size: 22px; }
  .inn-meta { font-size: 9.5px; color: rgba(244,241,230,.62); margin-top: 2px; }
  .sheet { border: 1px solid var(--line); border-radius: 14px; margin-top: 8px; overflow: hidden; break-inside: auto; }
  .bat th.name, .bat td.name { width: 30%; }
  .bat th.out, .bat td.out { width: 32%; text-align: left; color: var(--muted); font-size: 9.5px; }
  .bat td.out.live { color: var(--volt-ink); font-weight: 700; }
  .bowl th.name, .bowl td.name { width: 38%; }
  .nm { white-space: nowrap; }
  .nm .no { margin-left: 2px; }
  .face.big { width: 54px; height: 54px; font-size: 16px; border: 2px solid var(--brass); background: #fff; color: #8A6A20; }
  .yet { padding: 7px 12px; border-top: 1px solid var(--line); font-size: 10px; color: #3A3D36; }
  .fow { padding: 7px 12px 9px; border-top: 1px solid var(--line); margin: 0; }
  .fws { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 5px; }
  .pair { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 8px; margin-top: 8px; break-inside: avoid; }
  .box { border: 1px solid var(--line); border-radius: 14px; padding: 10px 12px; }
  .pss { display: flex; flex-direction: column; gap: 9px; margin-top: 8px; }
  .ps-top { display: flex; align-items: baseline; gap: 6px; }
  .ps-w { font-size: 8.5px; font-weight: 700; letter-spacing: 1px; text-transform: uppercase; color: var(--muted); }
  .ps-w.best { color: #8A6A20; background: #F7ECCE; border-radius: 99px; padding: 1px 6px; }
  .ps-un { font-size: 7.5px; font-weight: 800; letter-spacing: .8px; text-transform: uppercase; color: var(--volt-ink); background: #EEF9C8; border-radius: 99px; padding: 1px 6px; }
  .ps-r { margin-left: auto; font-family: 'Bricolage Grotesque', Inter, sans-serif; font-weight: 800; font-size: 14px; }
  .ps-r small { font-family: Inter, sans-serif; font-size: 9px; color: var(--faint); font-weight: 600; }
  .ps-track { height: 15px; border-radius: 8px; background: var(--soft); overflow: hidden; margin-top: 3px; }
  .ps-bar { display: flex; gap: 2px; height: 15px; border-radius: 8px; overflow: hidden; }
  .seg { min-width: 16px; display: flex; align-items: center; justify-content: center; font-size: 8.5px; font-weight: 800; }
  .seg.a { background: var(--volt); color: #0A0A0A; }
  .seg.b { background: var(--violet); color: #fff; }
  .seg.x { background: #DCDFD6; color: var(--muted); }
  .seg.z { flex: 1; color: var(--faint); font-weight: 600; }
  .ps-names { display: flex; justify-content: space-between; gap: 8px; margin-top: 3px; font-size: 9.5px; color: #3A3D36; font-weight: 600; }
  .obs { display: flex; flex-direction: column; margin-top: 6px; }
  .ob { display: flex; align-items: center; gap: 7px; padding: 4px 0; border-bottom: 1px solid #F1F2EE; }
  .ob:last-child { border-bottom: 0; }
  .ob-n { width: 16px; font-size: 9px; font-weight: 700; color: var(--faint); text-align: right; }
  .ob-who { width: 82px; font-size: 9px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .ob-balls { flex: 1; display: flex; flex-wrap: wrap; gap: 3px; }
  .bc { font-style: normal; min-width: 17px; height: 17px; padding: 0 3px; border-radius: 9px; display: inline-flex; align-items: center; justify-content: center; font-size: 8.5px; font-weight: 800; background: var(--soft); color: #3A3D36; }
  .bc.dot { color: var(--faint); }
  .bc.four { background: #D6EEF8; color: #0B6C93; }
  .bc.six { background: var(--volt); color: #0A0A0A; }
  .bc.wicket { background: var(--red); color: #fff; }
  .bc.extra { background: #E9E4FF; color: #4A35C9; }
  .ob-r { width: 30px; text-align: right; font-family: 'Bricolage Grotesque', Inter, sans-serif; font-weight: 800; font-size: 12px; }
  .ob-r em { font-style: normal; color: var(--red); font-size: 10px; }
</style>`;

/** Fonts and styles shared by every printed report (match reports and the record book). */
export const REPORT_HEAD = `<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500..800&family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet">
<style>
  @page { size: A4; margin: 12mm 12mm 14mm; }
  :root { --ink: #101210; --muted: #6B6F66; --faint: #A3A79D; --soft: #F4F5F1; --line: #E9EBE5; --volt: #D7FF3A; --volt-ink: #3D7400; --red: #E0301E; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { margin: 0; font-family: Inter, -apple-system, Helvetica, Arial, sans-serif; color: var(--ink); font-size: 10.5px; line-height: 1.35; background: #fff; }
  @media screen { body { padding: 28px; max-width: 840px; margin: 0 auto; } }
  .match { break-after: page; }
  .match:last-child { break-after: auto; }
  .brand, .side-score, .side-name, .result, .team, .total, .tile-n, .tile-v, .ghost, .logo { font-family: 'Bricolage Grotesque', Inter, sans-serif; }
  .label, .eyebrow, th, .tile-k, .series { font-size: 8.5px; font-weight: 700; letter-spacing: 1.3px; text-transform: uppercase; color: var(--muted); }

  /* Cover: the black scoreboard */
  .cover { position: relative; overflow: hidden; background: #0C0D0B; color: #F4F4EE; border-radius: 18px; padding: 16px 22px 14px;
    background-image: repeating-linear-gradient(90deg, rgba(255,255,255,.028) 0 44px, transparent 44px 88px), radial-gradient(120% 90% at 50% -20%, rgba(215,255,58,.20), transparent 60%); }
  .cover-top { display: flex; align-items: center; justify-content: space-between; }
  .brand { display: flex; align-items: center; gap: 7px; font-weight: 900; font-size: 18px; letter-spacing: .4px; }
  .logo { display: inline-flex; align-items: center; justify-content: center; width: 24px; height: 24px; margin-right: 8px; vertical-align: middle; }
  .logo svg { display: block; }
  .logo.sm { width: 15px; height: 15px; margin-right: 5px; }
  .cover-date { font-size: 10px; color: #9C9C94; font-weight: 500; }
  .cover .series { color: var(--volt); margin-top: 12px; }
  .board { display: flex; align-items: flex-end; gap: 16px; margin-top: 6px; position: relative; z-index: 1; }
  .side { flex: 1; }
  .side.right { text-align: right; }
  .side-name { font-weight: 800; font-size: 20px; color: #C9C9C1; display: flex; align-items: center; gap: 8px; }
  .side.right .side-name { justify-content: flex-end; }
  .win { font-family: Inter, sans-serif; font-style: normal; font-size: 8px; font-weight: 800; letter-spacing: 1.2px; background: var(--volt); color: #0A0A0A; border-radius: 99px; padding: 2px 7px; }
  .side-score { font-weight: 900; font-size: 56px; line-height: .95; letter-spacing: -1px; color: #F4F4EE; }
  .side-score span { color: #6F6F68; font-size: 32px; }
  .side.won .side-score { color: var(--volt); }
  .side.lost .side-score { color: #D9D9D1; }
  .side-ov { font-size: 10px; color: #9C9C94; margin-top: 2px; }
  .vs { font-family: 'Bricolage Grotesque', Inter, sans-serif; font-weight: 800; font-size: 18px; color: #5F5F59; padding-bottom: 30px; }
  .result { display: inline-block; margin-top: 10px; background: var(--volt); color: #0A0A0A; font-weight: 900; font-size: 19px; padding: 4px 12px 3px; border-radius: 8px; position: relative; z-index: 1; }
  .result.live { background: var(--red); color: #fff; }
  .toss { margin-top: 8px; font-size: 10px; color: #9C9C94; position: relative; z-index: 1; }
  .ghost { position: absolute; right: -6px; bottom: -22px; font-weight: 900; font-size: 120px; line-height: 1; color: rgba(255,255,255,.04); white-space: nowrap; }

  /* Highlight tiles */
  .tiles { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-top: 10px; break-inside: avoid; }
  .tile { background: var(--soft); border-radius: 14px; padding: 9px 12px; }
  .tile.mom { background: var(--volt); }
  .tile.mom .tile-k { color: #3B4A00; }
  .tile-v { font-weight: 900; font-size: 20px; line-height: 1.02; margin-top: 5px; }
  .tile-n { font-weight: 900; font-size: 26px; line-height: 1; margin-top: 5px; }
  .tile-n small { font-size: 13px; color: var(--muted); font-weight: 800; }
  .tile-s { font-size: 9.5px; color: var(--muted); margin-top: 4px; }
  .tile.mom .tile-s { color: #33400A; }

  /* Cards */
  .card { background: #fff; border: 1px solid var(--line); border-radius: 14px; padding: 12px 14px; }
  .card.flush { padding: 2px 0 0; overflow: hidden; }
  .card-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px; }
  .race { margin-top: 14px; break-inside: avoid; }
  .race svg { display: block; }
  .race .g { stroke: #EEF0EA; stroke-width: 1; }
  .race .g0 { stroke: #CFD2CA; stroke-width: 1; }
  .race .ax { font-size: 9px; fill: var(--faint); font-family: Inter, sans-serif; }
  .race .wk { fill: var(--red); stroke: #fff; stroke-width: 1.5; }
  .legend { display: flex; gap: 12px; }
  .lg { display: inline-flex; align-items: center; gap: 5px; font-size: 9.5px; font-weight: 600; color: #3A3D36; }
  .lg i { width: 14px; height: 4px; border-radius: 2px; display: inline-block; }
  .lg i.dot { width: 7px; height: 7px; border-radius: 50%; background: var(--red); }

  /* Innings */
  .innings { margin-top: 14px; }
  .innings { margin-top: 14px; }
  .innings.new-page { break-before: page; margin-top: 0; }
  .inn-head { display: flex; justify-content: space-between; align-items: flex-end; margin: 0 2px 8px; break-after: avoid; }
  .inn-head .eyebrow { display: inline-flex; align-items: center; gap: 6px; }
  .inn-head .eyebrow::before { content: ''; width: 14px; height: 4px; border-radius: 2px; background: var(--tint); }
  .team { font-weight: 900; font-size: 30px; line-height: 1; margin-top: 3px; }
  .inn-total { text-align: right; }
  .total { font-weight: 900; font-size: 36px; line-height: .95; }
  .total span { color: var(--faint); font-size: 24px; }
  .inn-meta { font-size: 9.5px; color: var(--muted); margin-top: 2px; }
  table { width: 100%; border-collapse: collapse; }
  thead { display: table-header-group; }
  tr { break-inside: avoid; }
  th { text-align: right; padding: 7px 12px 6px; font-size: 8px; border-bottom: 1px solid var(--line); }
  td { text-align: right; padding: 4px 12px; border-bottom: 1px solid #F1F2EE; font-variant-numeric: tabular-nums; vertical-align: middle; }
  tbody tr:last-child td { border-bottom: 0; }
  th.name, td.name { text-align: left; width: 44%; }
  th.runs, td.runs { width: 15%; }
  .who { font-weight: 600; font-size: 11px; display: flex; align-items: center; gap: 5px; }
  .face { flex: none; width: 18px; height: 18px; border-radius: 50%; margin-right: 2px; background: var(--line); display: inline-flex; align-items: center; justify-content: center; font-size: 7.5px; font-weight: 700; color: var(--faint); overflow: hidden; }
  img.face { object-fit: cover; }
  .no { color: var(--volt-ink); font-weight: 800; margin-left: -3px; }
  .mark { font-size: 7.5px; font-weight: 800; letter-spacing: .6px; text-transform: uppercase; color: var(--muted); background: var(--soft); border-radius: 4px; padding: 1px 4px; }
  .how { color: var(--muted); font-size: 9px; margin-top: 1px; font-weight: 400; }
  .how.live { color: var(--volt-ink); font-weight: 600; }
  td.runs b { font-size: 13px; font-weight: 800; }
  tr.top td { background: #FAFBF7; }
  .dim { color: var(--muted); }
  tr.foot td { background: var(--soft); border-bottom: 0; padding-top: 6px; padding-bottom: 6px; }
  tr.sum td { border-top: 1px solid var(--line); font-weight: 700; }
  tr.sum td.runs b { font-size: 14px; }
  .yet { padding: 8px 12px 9px; border-top: 1px solid var(--line); font-size: 10px; color: #3A3D36; }
  .yet .label { margin-right: 6px; }
  .fow { margin: 10px 2px 0; break-inside: avoid; }
  .fws { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 5px; }
  .fw { background: var(--soft); border-radius: 99px; padding: 3px 9px; font-size: 9.5px; color: #3A3D36; }
  .fw b { color: var(--ink); }
  .fw em { font-style: normal; color: var(--faint); margin-left: 2px; }
  .split { display: grid; grid-template-columns: 1.55fr 1fr; gap: 8px; margin-top: 10px; break-inside: avoid; }
  .wkts { display: inline-block; min-width: 18px; text-align: center; font-weight: 800; border-radius: 5px; padding: 1px 4px; }
  .wkts.hot { background: var(--volt); color: #0A0A0A; }
  .wkts.zero { color: var(--faint); font-weight: 600; }
  .overs { display: flex; flex-direction: column; }
  .ov-row { flex: 1; display: flex; align-items: flex-end; gap: 3px; margin-top: 6px; min-height: 84px; }
  .ov { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; }
  .ov-v { font-size: 8.5px; font-weight: 700; color: #3A3D36; margin-bottom: 2px; }
  .ov-bar { width: 100%; max-width: 18px; border-radius: 4px 4px 2px 2px; background: #DFE2DA; }
  .ov-w { height: 8px; display: flex; gap: 1.5px; align-items: center; margin-top: 2px; }
  .ov-w i { width: 4px; height: 4px; border-radius: 50%; background: var(--red); display: block; }
  .ov-n { font-size: 8px; color: var(--faint); }

  /* Footer */
  footer { break-before: avoid; margin-top: 10px; padding-top: 8px; border-top: 1px solid var(--line); color: var(--faint); font-size: 8.5px; display: flex; align-items: center; justify-content: center; }
</style>`;

/** The players' photos for the report being made: a small round one before each name, initials when there's none. */
let photosNow: Photos = {};
function face(name: string, size: '' | 'big' = '') {
  const photo = photoFor(photosNow, name);
  if (photo) return `<img class="face ${size}" src="${photo}" alt="">`;
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('');
  return `<span class="face ${size}">${esc(initials)}</span>`;
}

/** One HTML document, a match after another, ready for printing or turning into a PDF. */
export function matchReportHtml(matches: Match[], all: Match[] = matches, photos: Photos = {}): string {
  photosNow = photos;
  const title = matches.length === 1 ? `${matches[0].teams[0].name} vs ${matches[0].teams[1].name}` : `${matches.length} matches`;
  return `<!doctype html>
<html><head><meta charset="utf-8"><title>${esc(title)} · Crease</title>
${REPORT_HEAD}${MATCH_STYLE}</head>
<body>${matches.map((m) => matchHtml(m, all)).join('')}</body></html>`;
}


/**
 * A series in one report: the scoreline and who won it, the trophy and Man of the Series, the series in numbers, every
 * result with its Man of the Match, the leading run-scorers and wicket-takers, and the best days with bat and ball.
 * Each match's own scorecard is exported from that match.
 */
export function seriesReportHtml(seriesMatches: Match[], photos: Photos = {}): string {
  photosNow = photos;
  const s = seriesState(seriesMatches);
  const done = s.matches.filter((m) => matchState(m).result);
  const day = (t: number) => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  const span = s.matches.length ? `${day(s.matches[0].createdAt)} – ${day(s.matches[s.matches.length - 1].createdAt)}` : '';
  const [hi, lo] = [Math.max(...s.wins), Math.min(...s.wins)];
  const leadIdx = s.wins[0] > s.wins[1] ? 0 : s.wins[1] > s.wins[0] ? 1 : null;
  const eyebrow = `Series · best of ${s.of} · ${s.over ? `ended after ${s.played}` : `${s.played} played`}${s.ties ? ` · ${s.ties} tied` : ''}`;

  const board = s.teams
    .map((t, i) => {
      const won = s.winner ? s.winner === t : !s.over && leadIdx === i;
      return `<div class="side${won ? ' won' : ''}${i ? ' right' : ''}">
        ${crest(t, 56)}
        <div class="side-name">${esc(t)}${s.winner === t ? '<span class="win">Winners</span>' : ''}</div>
        <div class="side-score">${s.wins[i]}<span> win${s.wins[i] === 1 ? '' : 's'}</span></div>
      </div>`;
    })
    .join('<div class="vs">v</div>');

  // The trophy (once it's ended) and Man of the Series, side by side.
  const cup = s.over
    ? `<div class="mom"><div class="cup">🏆</div><div class="mom-body"><div class="mom-k">✦ ${s.winner ? 'Series winners' : 'Series drawn'} ✦</div><div class="mom-name">${s.winner ? esc(s.winner) : `${esc(s.teams[0])} &amp; ${esc(s.teams[1])}`}</div><div class="mom-s">${s.winner ? `Won ${hi}–${lo}` : `Level ${hi}–${lo}`} · ${s.played} match${s.played === 1 ? '' : 'es'}</div></div></div>`
    : `<div class="mom open"><div class="cup">🏆</div><div class="mom-body"><div class="mom-k">Series still on</div><div class="mom-name">${leadIdx === null ? `Level ${hi}–${lo}` : `${esc(s.teams[leadIdx])} lead ${hi}–${lo}`}</div><div class="mom-s">The trophy goes to whoever has more wins when it ends</div></div></div>`;
  const mos = s.best
    ? `<div class="mom"><div class="mom-face">${face(s.best.name, 'big')}<span class="mom-medal">★</span></div><div class="mom-body"><div class="mom-k">✦ Man of the series${s.over ? '' : ' so far'} ✦</div><div class="mom-name">${esc(s.best.name)}</div><div class="mom-team">${crest(s.best.team, 14)}${esc(s.best.team)}</div><div class="mom-s">${esc(s.best.summary)}</div></div></div>`
    : '';

  // The series in numbers.
  const states = done.map((m) => ({ m, st: matchState(m) }));
  const inns = states.flatMap(({ m, st }) => st.innings.slice(0, 2).filter((x) => x.legalBalls > 0).map((x) => ({ m, x })));
  const sum = (f: (x: InningsState) => number) => inns.reduce((n, { x }) => n + f(x), 0);
  const highest = [...inns].sort((a, b) => b.x.runs - a.x.runs)[0];
  const numbers = [
    ['Matches', done.length],
    ['Runs', sum((x) => x.runs)],
    ['Wickets', sum((x) => x.wickets)],
    ['Fours', sum((x) => x.batters.reduce((n, b) => n + b.fours, 0))],
    ['Sixes', sum((x) => x.batters.reduce((n, b) => n + b.sixes, 0))],
    ['Highest total', highest ? `${highest.x.runs}/${highest.x.wickets}<small> · ${esc(highest.x.battingTeam.name.split(' ').pop()!)}</small>` : '–'],
  ]
    .map(([k, v]) => `<div class="num"><div class="num-v">${v}</div><div class="num-k">${k}</div></div>`)
    .join('');

  // Every match: both scores, the result and the Man of the Match.
  const scoreOf = (st: MatchState, teamId: string) => {
    const x = st.innings.slice(0, 2).find((i) => i.battingTeam.id === teamId && i.legalBalls + i.runs > 0);
    return x ? `${x.runs}/${x.wickets} <small>(${oversText(x.legalBalls)})</small>` : '–';
  };
  const results = s.matches
    .map((m) => {
      const st = matchState(m);
      const winner = m.teams.find((t) => t.id === st.winner);
      const potm = st.result ? playerOfTheMatch(m) : null;
      const a = m.teams.find((t) => t.name.trim().toLowerCase() === s.teams[0].trim().toLowerCase()) ?? m.teams[0];
      const b = m.teams.find((t) => t.id !== a.id)!;
      const dot = winner ? `<i class="rd" style="background:${sideColour(winner.name).ink}"></i>` : '<i class="rd tie"></i>';
      return `<tr>
        <td class="mn">${m.series!.number}</td>
        <td class="dt">${esc(new Date(m.createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }))}</td>
        <td class="sc${st.winner === a.id ? ' w' : ''}">${scoreOf(st, a.id)}</td>
        <td class="sc${st.winner === b.id ? ' w' : ''}">${scoreOf(st, b.id)}</td>
        <td class="rs">${st.result ? `${dot}${esc(st.result)}` : '<span class="live">In progress</span>'}</td>
        <td class="pm">${potm ? `<div class="pmw">${face(potm.name)}<span>${esc(potm.name)}</span></div>` : ''}</td>
      </tr>`;
    })
    .join('');

  // The leaders, with bat and with ball.
  const careers = careerStats(done);
  const runs = [...careers].filter((c) => c.batting.runs > 0).sort((x, y) => y.batting.runs - x.batting.runs).slice(0, 5);
  const wkts = [...careers].filter((c) => c.bowling.wickets > 0).sort((x, y) => y.bowling.wickets - x.bowling.wickets || x.bowling.runs - y.bowling.runs).slice(0, 5);
  const who = (c: (typeof careers)[number], i: number) =>
    `<td class="rk">${i + 1}</td><td class="name"><div class="who">${face(c.name)}<span class="nm">${esc(c.name)}</span></div><div class="tm">${esc(c.team)}</div></td>`;
  const runRows = runs
    .map((c, i) => {
      const b = c.batting;
      const outs = b.innings - b.notOuts;
      return `<tr>${who(c, i)}<td><b>${b.runs}</b></td><td>${b.innings}</td><td>${b.highest}${b.highestNotOut ? '*' : ''}</td><td class="dim">${outs ? (b.runs / outs).toFixed(1) : '–'}</td><td class="dim">${sr(b.runs, b.balls)}</td></tr>`;
    })
    .join('');
  const wktRows = wkts
    .map((c, i) => {
      const w = c.bowling;
      return `<tr>${who(c, i)}<td><b>${w.wickets}</b></td><td>${oversText(w.balls)}</td><td>${w.best ? `${w.best.wickets}/${w.best.runs}` : '–'}</td><td class="dim">${econ(w.runs, w.balls)}</td></tr>`;
    })
    .join('');

  // The best days: top innings and best figures in a single match.
  const lines = careers.flatMap((c) => c.history.map((h) => ({ c, h })));
  const topInns = lines
    .filter(({ h }) => h.bat && h.bat.runs > 0)
    .sort((x, y) => y.h.bat!.runs - x.h.bat!.runs || x.h.bat!.balls - y.h.bat!.balls)
    .slice(0, 3);
  const topSpells = lines
    .filter(({ h }) => h.bowl && h.bowl.wickets > 0)
    .sort((x, y) => y.h.bowl!.wickets - x.h.bowl!.wickets || x.h.bowl!.runs - y.h.bowl!.runs)
    .slice(0, 3);
  const matchNo = (id: string) => s.matches.find((m) => m.id === id)?.series!.number;
  const best = (title: string, list: typeof lines, fig: (h: (typeof lines)[number]['h']) => string) =>
    `<div class="box"><div class="label">${title}</div><div class="bests">${list
      .map(({ c, h }) => `<div class="bd">${face(c.name)}<div class="bd-who"><div class="bd-n">${esc(c.name)}</div><div class="bd-s">v ${esc(h.opponent)} · match ${matchNo(h.matchId) ?? ''}</div></div><div class="bd-f">${fig(h)}</div></div>`)
      .join('') || '<div class="bd-s">None yet</div>'}</div></div>`;

  const body = `<article class="match">
    <section class="cover">
      <div class="cover-top">
        <div class="brand"><span class="logo">${appIconSvg(24, { id: 'hs' })}</span>Crease</div>
        <div class="cover-date">${esc(span)}</div>
      </div>
      <div class="series">${esc(eyebrow)}</div>
      <div class="s-name">${esc(s.name)}</div>
      <div class="board">${board}</div>
      <div class="result${s.over ? '' : ' open'}">${esc(s.status)}</div>
    </section>
    <section class="hls s-hls">${cup}${mos}</section>
    <section class="nums">${numbers}</section>

    <div class="s-title">Results</div>
    <div class="sheet"><table class="res">
      <thead><tr><th class="mn">#</th><th class="dt">Date</th><th class="sc">${esc(s.teams[0])}</th><th class="sc">${esc(s.teams[1])}</th><th class="rs">Result</th><th class="pm">Man of the match</th></tr></thead>
      <tbody>${results}</tbody>
    </table></div>

    <div class="pair s-pair">
      <div><div class="s-title">Most runs</div><div class="sheet"><table class="ld">
        <thead><tr><th class="rk"></th><th class="name">Batter</th><th>R</th><th>Inn</th><th>HS</th><th>Avg</th><th>SR</th></tr></thead>
        <tbody>${runRows || '<tr><td class="name">No runs yet</td></tr>'}</tbody></table></div></div>
      <div><div class="s-title">Most wickets</div><div class="sheet"><table class="ld">
        <thead><tr><th class="rk"></th><th class="name">Bowler</th><th>W</th><th>O</th><th>Best</th><th>Econ</th></tr></thead>
        <tbody>${wktRows || '<tr><td class="name">No wickets yet</td></tr>'}</tbody></table></div></div>
    </div>
    <div class="pair">
      ${best('Top scores', topInns, (h) => `${h.bat!.runs}${h.bat!.notOut ? '*' : ''}<small> (${h.bat!.balls})</small>`)}
      ${best('Best bowling', topSpells, (h) => `${h.bowl!.wickets}/${h.bowl!.runs}<small> (${oversText(h.bowl!.balls)})</small>`)}
    </div>
    <footer><span class="logo sm">${appIconSvg(15, { id: 'fs' })}</span> Scored ball by ball with Crease</footer>
  </article>`;

  return `<!doctype html>
<html><head><meta charset="utf-8"><title>${esc(s.name)} · Crease</title>
${REPORT_HEAD}${MATCH_STYLE}${SERIES_STYLE}</head>
<body>${body}</body></html>`;
}

/** The series report's own pieces, on top of the match report's look. */
const SERIES_STYLE = `<style>
  .s-name { font-family: 'Bricolage Grotesque', Inter, sans-serif; font-weight: 800; font-size: 34px; line-height: 1; letter-spacing: -.6px; margin-top: 4px; }
  .cover .side-score span { font-size: 16px; letter-spacing: 0; }
  .cover .vs { margin-top: 64px; }
  .result.open { background: rgba(244,241,230,.12); color: var(--ivory); border: 1px solid rgba(244,241,230,.25); }
  .s-hls { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
  .cup { flex: none; width: 54px; height: 54px; border-radius: 50%; border: 2px solid var(--brass); background: #fff; display: flex; align-items: center; justify-content: center; font-size: 26px; }
  .mom.open { border-style: dashed; background: var(--soft); border-color: var(--line); }
  .mom.open .mom-name { font-size: 16px; }
  .s-title { font-family: 'Bricolage Grotesque', Inter, sans-serif; font-weight: 800; font-size: 15px; margin: 14px 2px 0; break-after: avoid; }
  .s-pair { margin-top: 0; }
  .res th, .res td { padding-left: 8px; padding-right: 8px; }
  .res .mn { width: 5%; text-align: center; font-weight: 800; }
  .res .dt { width: 9%; text-align: left; color: var(--muted); white-space: nowrap; }
  .res .sc { width: 15%; text-align: left; white-space: nowrap; }
  .res td.sc small { color: var(--faint); font-size: 8.5px; }
  .res td.sc.w { font-weight: 800; }
  .res .rs { text-align: left; font-weight: 600; }
  .res .pm { width: 25%; text-align: left; }
  .pmw { display: flex; align-items: center; gap: 5px; font-size: 9.5px; color: #3A3D36; font-weight: 600; white-space: nowrap; }
  .rd { display: inline-block; width: 7px; height: 7px; border-radius: 50%; margin-right: 6px; vertical-align: 1px; }
  .rd.tie { background: var(--faint); }
  .live { color: var(--red); font-weight: 700; }
  .ld { table-layout: fixed; }
  .ld th, .ld td { padding-left: 4px; padding-right: 6px; }
  .ld .rk { width: 18px; text-align: center; color: var(--faint); font-weight: 800; padding-left: 6px; }
  .ld th.name, .ld td.name { width: auto; }
  .ld th:not(.name):not(.rk), .ld td:not(.name):not(.rk) { width: 11%; }
  .ld .nm { white-space: normal; }
  .ld .tm { font-size: 8.5px; color: var(--faint); margin: 1px 0 0 26px; }
  .bests { display: flex; flex-direction: column; gap: 8px; margin-top: 8px; }
  .bd { display: flex; align-items: center; gap: 8px; }
  .bd-who { flex: 1; min-width: 0; }
  .bd-n { font-weight: 700; font-size: 10.5px; }
  .bd-s { font-size: 9px; color: var(--muted); }
  .bd-f { font-family: 'Bricolage Grotesque', Inter, sans-serif; font-weight: 800; font-size: 17px; white-space: nowrap; }
  .bd-f small { font-family: Inter, sans-serif; font-size: 9px; color: var(--faint); font-weight: 600; }
</style>`;
