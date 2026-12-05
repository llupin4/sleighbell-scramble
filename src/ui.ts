// HTML menu layer over the canvas: title, mode pick, character deal,
// controls, results, highscores, about and pause.

import { characterById, type Character } from './game/roster';
import type { RaceResult } from './game/sim';
import { loadScores, browserStore, sortScores, type ScoreRecord } from './game/scores';
import { SCORE, RACE } from './game/constants';
import { drawPortrait } from './render/renderer';
import { CREATOR } from './config';
import { TIMES, WEATHERS, type TimeOfDay, type Weather } from './render/three/conditions';

export type Screen =
  | 'title' | 'mode' | 'conditions' | 'deal' | 'controls'
  | 'results' | 'scores' | 'about' | 'paused' | 'none';

export interface UiCallbacks {
  onNewGame(): void;
  onMode(mode: 'solo' | 'coop'): void;
  onConditions(time: TimeOfDay, weather: Weather, laps: number): void;
  onDealPick(id: string): void;
  onStart(): void;
  onRematch(): void;
  onMenu(): void;
  onResume(): void;
  onQuitToMenu(): void;
  onBack(): void;
  onOpenScores(): void;
  onOpenAbout(): void;
}

export class Ui {
  private toastTimer: number | undefined;
  /** Conditions picks; the night pond is the default look. */
  private selTime: TimeOfDay = 'night';
  private selWeather: Weather = 'clear';
  /** Off by default: the pond picks light and weather unless customised. */
  private customize = false;
  /** Race length pick; laps, not minutes, decide the race. */
  private selLaps: number = RACE.laps;
  private finishedEl: HTMLElement | null = null;
  /** One half of the finished overlay per player slot, so split screen
   *  shows each player's callout over their own view. */
  private finHalves: HTMLElement[] = [];
  /** Solo races hide the P2 column from the controls dialog. */
  private solo = true;

  /** Called when the player picks a mode; controls the controls dialog. */
  setSolo(solo: boolean): void {
    this.solo = solo;
  }

  constructor(
    private root: HTMLElement,
    private toastEl: HTMLElement,
    private cb: UiCallbacks,
  ) {
    this.finishedEl = document.getElementById('finished');
    this.finHalves = [0, 1].map(() => {
      const half = el('div', 'fin-half');
      this.finishedEl?.appendChild(half);
      return half;
    });
  }

  /** FINISHED! plus the finishing position over the finished player's half
   *  of the screen; in solo the single half spans the whole view. */
  showFinished(place: number, slot = 0): void {
    if (!this.finishedEl) return;
    this.finishedEl.classList.toggle('solo', this.solo);
    const half = this.finHalves[this.solo ? 0 : slot === 1 ? 1 : 0];
    half.innerHTML = '';
    const word = el('div', 'fin-word');
    word.textContent = 'FINISHED!';
    const big = el('div', 'fin-place');
    big.textContent = ordinal(place);
    half.append(word, big);
    this.finishedEl.classList.remove('hidden');
    // Restart the pop-in animation even on a back-to-back finish.
    half.classList.remove('pop');
    void half.offsetWidth;
    half.classList.add('pop');
    // No auto-hide: the race may still be running after a human finishes,
    // so the overlay stays until results replace it or we leave the race.
  }

  hideFinished(): void {
    this.finishedEl?.classList.add('hidden');
    // Drop stale callouts so a rematch cannot show the last race's places.
    for (const half of this.finHalves) half.innerHTML = '';
  }

  show(screen: Screen): void {
    // Pausing mid-race must not wipe the finished overlay; leaving does.
    if (screen !== 'paused') this.hideFinished();
    this.root.innerHTML = '';
    this.root.classList.toggle('hidden', screen === 'none');
    if (screen === 'none') return;
    const panel = el('div', 'panel');
    this.root.appendChild(panel);
    switch (screen) {
      case 'title': this.title(panel); break;
      case 'mode': this.mode(panel); break;
      case 'conditions': this.conditions(panel); break;
      case 'controls': this.controls(panel); break;
      case 'scores': this.scores(panel); break;
      case 'about': this.about(panel); break;
      case 'paused': this.paused(panel); break;
      default: break;
    }
  }

  /** Character deal screen; the deal is stable while shown. */
  showDeal(cards: Character[], phase: 'p1' | 'p2', picked: string[]): void {
    this.root.innerHTML = '';
    this.root.classList.remove('hidden');
    const panel = el('div', 'panel');
    this.root.appendChild(panel);
    txt(panel, 'h1', null, phase === 'p1' ? 'PLAYER 1 — CHOOSE YOUR SLED' : 'PLAYER 2 — CHOOSE YOUR SLED');
    if (picked.length > 0) {
      txt(panel, 'p', 'hint', `P1 has chosen ${characterById(picked[0]).name}.`);
    }
    const row = el('div', 'cards');
    panel.appendChild(row);
    for (const c of cards) {
      const taken = picked.includes(c.id);
      const card = el('button', `card${taken ? ' taken' : ''}`);
      card.disabled = taken;
      const art = document.createElement('canvas');
      art.width = 84;
      art.height = 96;
      art.className = 'card-art';
      card.appendChild(art);
      txt(card, 'span', 'card-name', c.name);
      if (!taken) card.addEventListener('click', () => this.cb.onDealPick(c.id));
      row.appendChild(card);
      drawPortrait(art, c.id);
    }
    txt(panel, 'p', 'hint', 'Characters handle alike — pick by silhouette.');
  }

  showResults(results: RaceResult[]): void {
    this.hideFinished();
    this.root.innerHTML = '';
    this.root.classList.remove('hidden');
    const panel = el('div', 'panel');
    this.root.appendChild(panel);
    txt(panel, 'h1', null, 'FINAL STANDINGS');

    const table = el('table', 'results');
    panel.appendChild(table);
    const head = table.createTHead().insertRow();
    for (const t of ['Place', 'Racer', 'Laps', 'Lap Pts', 'Finish Bonus', 'Points']) th(head, t);
    const body = table.createTBody();
    const sorted = [...results].sort((a, b) => a.place - b.place);
    for (const r of sorted) {
      const row = body.insertRow();
      if (r.isHuman) row.className = 'human-row';
      // Lap points and the finish bonus stay separate columns so a player
      // can see what the placement was actually worth.
      const lapPts = r.laps * SCORE.perLap;
      const bonus = SCORE.placeBonus[r.place - 1] ?? 0;
      td(row, ordinal(r.place));
      td(row, characterById(r.character).name + (r.isHuman ? ` (P${r.slot + 1})` : ''));
      td(row, String(r.laps));
      td(row, String(lapPts));
      td(row, String(bonus));
      td(row, String(r.points));
      if (r.isHuman) {
        txt(panel, 'p', 'breakdown',
          `P${r.slot + 1}: ${r.laps} × ${SCORE.perLap} = ${lapPts} lap points + ${ordinal(r.place)} finish bonus ${bonus} = ${r.points} points`);
      }
    }

    const btns = el('div', 'btn-row');
    panel.appendChild(btns);
    button(btns, 'Race Again', () => this.cb.onRematch(), 'primary');
    button(btns, 'Main Menu', () => this.cb.onMenu());
  }

  private title(panel: HTMLElement): void {
    txt(panel, 'h1', null, 'SLEIGHBELL SCRAMBLE');
    txt(panel, 'p', 'tagline', 'Laps, not minutes, decide it. Meet you at the millpond.');
    const btns = el('div', 'btn-row');
    panel.appendChild(btns);
    button(btns, 'New Game', () => this.cb.onNewGame(), 'primary');
    button(btns, 'Highscores', () => this.cb.onOpenScores());
    button(btns, 'About', () => this.cb.onOpenAbout());
  }

  private mode(panel: HTMLElement): void {
    txt(panel, 'h1', null, 'NEW GAME');
    const btns = el('div', 'btn-row');
    panel.appendChild(btns);
    button(btns, 'Solo', () => this.cb.onMode('solo'), 'primary');
    button(btns, 'Two Players', () => this.cb.onMode('coop'));
    button(btns, 'Back', () => this.cb.onBack());
    txt(panel, 'p', 'hint', 'Six racers. The laps decide it. The bell rings when the last sled takes the line.');
  }

  /** Time of day and weather for Clocktower Common; optional custom pick. */
  private conditions(panel: HTMLElement): void {
    // Tight rhythm: race length plus the customize columns must fit 960x540.
    panel.classList.add('tight');
    txt(panel, 'h1', null, 'CONDITIONS');

    // Race length is always configurable; light and weather are not. A
    // compact row keeps the dialog from scrolling at the 960x540 design size.
    txt(panel, 'h2', null, 'RACE LENGTH');
    const lapRow = el('div', 'btn-row inline');
    panel.appendChild(lapRow);
    for (const laps of RACE.lapOptions) {
      button(
        lapRow,
        `${laps} laps`,
        () => {
          this.selLaps = laps;
          this.show('conditions');
        },
        laps === this.selLaps ? 'sel' : '',
      );
    }
    // The picker is opt-in: unchecked leaves light and weather to chance.
    const row = el('label', 'check-row');
    const check = el('input');
    check.type = 'checkbox';
    check.checked = this.customize;
    check.addEventListener('change', () => {
      this.customize = check.checked;
      this.show('conditions');
    });
    const span = el('span');
    span.textContent = 'Customize conditions';
    row.appendChild(check);
    row.appendChild(span);
    panel.appendChild(row);

    if (this.customize) {
      const cols = el('div', 'cond-cols');
      panel.appendChild(cols);

      const timeCol = el('div', 'cond-col');
      txt(timeCol, 'h2', null, 'TIME OF DAY');
      const timeStack = el('div', 'cond-stack');
      timeCol.appendChild(timeStack);
      cols.appendChild(timeCol);
      const timeLabels: Array<[TimeOfDay, string]> = [
        ['morning', 'Morning — low sun, long shadows'],
        ['noon', 'Noon — bright snow'],
        ['dusk', 'Dusk — fir tops catch the light'],
        ['night', 'Night — workshop windows aglow'],
      ];
      for (const [t, label] of timeLabels) {
        button(timeStack, label, () => {
          this.selTime = t;
          this.show('conditions');
        }, t === this.selTime ? 'sel' : '');
      }

      const weatherCol = el('div', 'cond-col');
      txt(weatherCol, 'h2', null, 'WEATHER');
      const weatherStack = el('div', 'cond-stack');
      weatherCol.appendChild(weatherStack);
      cols.appendChild(weatherCol);
      const weatherLabels: Array<[Weather, string]> = [
        ['clear', 'Clear'],
        ['lightsnow', 'Light snow'],
        ['blizzard', 'Blizzard'],
      ];
      for (const [w, label] of weatherLabels) {
        button(weatherStack, label, () => {
          this.selWeather = w;
          this.show('conditions');
        }, w === this.selWeather ? 'sel' : '');
      }
    }

    txt(panel, 'p', 'hint', 'In a blizzard the far bank fades, but the peppermints and boost strip stay in view.');
    const btns = el('div', 'btn-row inline');
    panel.appendChild(btns);
    button(
      btns,
      'To the Grid',
      () => {
        const time = this.customize ? this.selTime : TIMES[Math.floor(Math.random() * TIMES.length)];
        const weather = this.customize ? this.selWeather : WEATHERS[Math.floor(Math.random() * WEATHERS.length)];
        this.cb.onConditions(time, weather, this.selLaps);
      },
      'primary',
    );
    button(btns, 'Back', () => this.cb.onBack());
  }

  private controls(panel: HTMLElement): void {
    // Wide panel with the two tables side by side so the dialog never
    // scrolls, even at the 960x540 design size.
    panel.classList.add('wide');
    txt(panel, 'h1', null, 'CONTROLS');
    const duo = el('div', 'duo');
    panel.appendChild(duo);
    const left = el('div', 'duo-col');
    const right = el('div', 'duo-col');
    duo.appendChild(left);
    duo.appendChild(right);
    txt(left, 'h2', null, 'DRIVING');
    txt(right, 'h2', null, 'POWER-UPS');
    const table = el('table', 'controls');
    left.appendChild(table);
    const head = table.createTHead().insertRow();
    for (const t of this.solo ? ['Action', 'Your keys'] : ['Action', 'P1', 'P2']) th(head, t);
    const rows: Array<[string, string, string]> = [
      ['Steer', 'A / D', '← / →'],
      ['Brake', 'S', '↓'],
      ['Spend candy on boost', 'W', '↑'],
      ['Use held item', 'Left Shift', 'Enter'],
      ['Pause', 'Escape', 'Escape'],
    ];
    const body = table.createTBody();
    for (const [a, p1, p2] of rows) {
      const row = body.insertRow();
      td(row, a);
      td(row, p1);
      // Solo players see one column; the arrow keys still work in Solo.
      if (!this.solo) td(row, p2);
    }
    const pt = el('table', 'controls');
    right.appendChild(pt);
    const phead = pt.createTHead().insertRow();
    for (const t of ['Pickup', 'Use with', 'What it does']) th(phead, t);
    const itemKey = this.solo ? 'Left Shift' : 'Left Shift / Enter';
    const prows: Array<[string, string, string]> = [
      ['Candy discs', this.solo ? 'W' : 'W / ↑', 'Spend 3 peppermints for a burst of speed. The peppermints on your HUD count them.'],
      ['Puff', itemKey, 'A present grants one item. Thrown behind your sled; the first rival through it slows down.'],
      ['Shield', itemKey, 'Blocks one puff for five seconds. A hit consumes it.'],
    ];
    const pbody = pt.createTBody();
    for (const [a, p1, p2] of prows) {
      const row = pbody.insertRow();
      td(row, a);
      td(row, p1);
      td(row, p2);
    }
    txt(
      panel,
      'p',
      'hint',
      this.solo
        ? 'Auto-accelerate is on. Braking tightens your turn. The arrow keys work in Solo too. Roaming coins and presents appear at random places on the course.'
        : 'Auto-accelerate is on. Braking tightens your turn. Roaming coins and presents appear at random places on the course.',
    );
    const btns = el('div', 'btn-row');
    panel.appendChild(btns);
    button(btns, 'Start Race', () => this.cb.onStart(), 'primary');
    button(btns, 'Back', () => this.cb.onBack());
  }

  private scores(panel: HTMLElement): void {
    txt(panel, 'h1', null, 'HIGHSCORES');
    const records: ScoreRecord[] = sortScores(loadScores(browserStore()));
    if (records.length === 0) {
      txt(panel, 'p', 'empty', 'No completed races yet. The pond is waiting.');
    } else {
      const wrap = el('div', 'score-scroll');
      panel.appendChild(wrap);
      const table = el('table', 'scores');
      wrap.appendChild(table);
      const head = table.createTHead().insertRow();
      for (const t of ['Points', 'Racer', 'Slot', 'Mode', 'Laps', 'Place', 'Date']) th(head, t);
      const body = table.createTBody();
      for (const r of records) {
        const row = body.insertRow();
        td(row, String(r.points));
        td(row, characterById(r.character).name);
        td(row, `P${r.slot + 1}`);
        td(row, r.mode === 'coop' ? 'Two Players' : 'Solo');
        td(row, String(r.laps));
        td(row, ordinal(r.place));
        td(row, new Date(r.date).toLocaleString());
      }
    }
    const btns = el('div', 'btn-row');
    panel.appendChild(btns);
    button(btns, 'Back', () => this.cb.onBack());
  }

  private about(panel: HTMLElement): void {
    txt(panel, 'h1', null, 'ABOUT');
    txt(panel, 'p', null, `Concept and direction: ${CREATOR}.`);
    txt(panel, 'p', null,
      'Implementation: unsloth/Qwen4-35B-A3B-GGUF (UD-Q4_K_XL) via Pi on llama-server.');
    txt(panel, 'p', null, 'Third-party assets: none — every sprite, sound and drift is generated in code.');
    // Quoted from SCORE so the copy cannot drift from the rules again.
    txt(panel, 'p', 'scoring-rule',
      `Scoring: ${SCORE.perLap} points for every completed lap, plus a finish bonus of ` +
      `${SCORE.placeBonus.join(', ')} for first through sixth place. A lap needs every ` +
      'sector gate in order, then a forward crossing of the finish line. Results list lap ' +
      'points and finish bonus in separate columns. The highscore list sorts by points ' +
      'first, then by place, then by earlier entry.');
    const btns = el('div', 'btn-row');
    panel.appendChild(btns);
    button(btns, 'Back', () => this.cb.onBack());
  }

  private paused(panel: HTMLElement): void {
    txt(panel, 'h1', null, 'PAUSED');
    txt(panel, 'p', 'hint', 'The clock and every effect are frozen until you resume.');
    const btns = el('div', 'btn-row');
    panel.appendChild(btns);
    button(btns, 'Resume', () => this.cb.onResume(), 'primary');
    button(btns, 'Quit to Menu', () => this.cb.onQuitToMenu());
  }

  toast(message: string): void {
    this.toastEl.textContent = message;
    this.toastEl.classList.add('show');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toastEl.classList.remove('show'), 2600);
  }
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (className) e.className = className;
  return e;
}

function txt(parent: HTMLElement, tag: string, className: string | null, text: string): void {
  const e = el(tag as keyof HTMLElementTagNameMap, className ?? undefined);
  e.textContent = text;
  parent.appendChild(e);
}

function th(row: HTMLTableRowElement, text: string): void {
  const e = document.createElement('th');
  e.textContent = text;
  row.appendChild(e);
}

function td(row: HTMLTableRowElement, text: string): void {
  row.insertCell().textContent = text;
}

function button(parent: HTMLElement, label: string, onClick: () => void, cls = ''): void {
  const b = el('button', `menu-btn${cls ? ` ${cls}` : ''}`);
  b.textContent = label;
  b.addEventListener('click', onClick);
  parent.appendChild(b);
}

function ordinal(n: number): string {
  const suffix = n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th';
  return `${n}${suffix}`;
}