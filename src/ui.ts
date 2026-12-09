// HTML menu layer over the canvas: title, mode pick, character deal,
// controls, results, highscores, about and pause.

import { characterById, type Character } from './game/roster';
import type { RaceResult } from './game/sim';
import { loadScores, browserStore, sortScores, type ScoreRecord } from './game/scores';
import { SCORE } from './game/constants';
import { TRACKS, Track, trackById, type TrackDef } from './game/track';
import { drawCourseThumb, landmarkNames, lapSeconds, reliefWord } from './render/courseart';
import { drawPortrait } from './render/renderer';
import { CREATOR } from './config';
import { TIMES, WEATHERS, TIME_PRESETS, type TimeOfDay, type Weather } from './render/three/conditions';

export type Screen =
  | 'title' | 'mode' | 'course' | 'conditions' | 'deal' | 'controls'
  | 'results' | 'scores' | 'about' | 'paused' | 'none';

/** Same base lookup as CharacterArt: tests run without Vite's env. */
const ART_BASE =
  (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? './';

/** Card art is 11rem by 7.25rem on screen (see style.css) at 1rem = 16px. */
const CARD_W = 176;
const CARD_H = 116;
/** Backing store multiplier: the silhouette's thin lines stay crisp when the
 *  cabinet scales past the 960x540 design size. */
const CARD_SS = 2;

export interface UiCallbacks {
  onNewGame(): void;
  onMode(mode: 'solo' | 'coop'): void;
  /** A course card was taken: the game swaps its course and moves on. */
  onCourse(id: string): void;
  onConditions(time: TimeOfDay, weather: Weather, laps: number): void;
  /** A time or weather button was pressed: the backdrop re-lights to match
   *  before the player commits, so the pick is seen, not only read. */
  onPreviewConditions(time: TimeOfDay, weather: Weather): void;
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
  /** Course pick. Each TrackDef carries its own race lengths, so a longer
   *  course can offer fewer of them. */
  private selCourse: TrackDef = TRACKS[0];
  /** Race length pick; laps, not minutes, decide the race. */
  private selLaps: number = TRACKS[0].laps.def;
  private finishedEl: HTMLElement | null = null;
  /** One half of the finished overlay per player slot, so split screen
   *  shows each player's callout over their own view. */
  private finHalves: HTMLElement[] = [];
  /** Solo races hide the P2 column from the controls dialog. */
  private solo = true;

  /** The menus take their light from the hour drawn behind them (see the
   *  [data-light] blocks in style.css). Call it whenever the scene re-lights. */
  setLight(time: TimeOfDay): void {
    this.root.dataset.light = time;
  }

  /** Every dialog is a wrapped present: the panel plus a ribbon band and a
   *  bow drawn by the wrapper, outside the panel so its scrolling cannot
   *  clip them. Returns the panel to fill. */
  private mount(): HTMLElement {
    const gift = el('div', 'gift');
    const panel = el('div', 'panel');
    const bow = el('i', 'bow');
    gift.append(panel, bow);
    this.root.appendChild(gift);
    return panel;
  }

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
    this.root.dataset.screen = screen;
    if (screen === 'none') return;
    const panel = this.mount();
    switch (screen) {
      case 'title': this.title(panel); break;
      case 'mode': this.mode(panel); break;
      case 'course': this.course(panel); break;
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
    this.root.dataset.screen = 'deal';
    const panel = this.mount();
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
      // The same front-view art the race billboards use, so the card shows
      // the rider the player will steer. The old canvas portrait is the
      // fallback for a character without a front frame.
      const art = document.createElement('img');
      art.className = 'card-art';
      art.alt = '';
      art.src = `${ART_BASE}characters/${c.id}-front.svg`;
      art.addEventListener('error', () => {
        const fallback = document.createElement('canvas');
        fallback.width = 84;
        fallback.height = 96;
        fallback.className = 'card-art pixel';
        art.replaceWith(fallback);
        drawPortrait(fallback, c.id);
      });
      card.appendChild(art);
      txt(card, 'span', 'card-name', c.name);
      if (!taken) card.addEventListener('click', () => this.cb.onDealPick(c.id));
      row.appendChild(card);
    }
    txt(panel, 'p', 'hint', 'Characters handle alike — pick by silhouette.');
  }

  showResults(results: RaceResult[]): void {
    this.hideFinished();
    this.root.innerHTML = '';
    this.root.classList.remove('hidden');
    const panel = this.mount();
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
    // Two lines so the title can run large in the left-hand column and leave
    // the attract race visible on the right.
    const h1 = el('h1', 'title-word');
    // The second word steps right, like a racer logo set on a slant.
    const second = el('span', 'title-step');
    second.textContent = 'SCRAMBLE';
    h1.append('SLEIGHBELL', el('br'), second);
    panel.appendChild(h1);
    txt(panel, 'p', 'tagline', 'Fun holiday races around the millpond — candy, presents and a friendly bell.');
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
  }

  /**
   * Course pick: one card per course in the catalogue. The card art comes from
   * the same centreline samples the race drives, so a card cannot promise a
   * corner the course does not have.
   */
  private course(panel: HTMLElement): void {
    panel.classList.add('wide');
    txt(panel, 'h1', null, 'CHOOSE YOUR COURSE');
    const row = el('div', 'cards courses');
    panel.appendChild(row);
    for (const def of TRACKS) row.appendChild(this.courseCard(def));
    const btns = el('div', 'btn-row');
    panel.appendChild(btns);
    button(btns, 'Back', () => this.cb.onBack());
  }

  private courseCard(def: TrackDef): HTMLElement {
    const track = new Track(def);
    const card = el('button', `card course-card${def.id === this.selCourse.id ? ' sel' : ''}`);
    const art = document.createElement('canvas');
    art.width = CARD_W * CARD_SS;
    art.height = CARD_H * CARD_SS;
    art.className = 'course-art';
    card.appendChild(art);
    txt(card, 'span', 'card-name course-name', def.name);
    txt(card, 'span', 'course-blurb', def.blurb);
    const tags = el('span', 'course-tags');
    card.appendChild(tags);
    // Every figure on the card is derived: length from the samples, the lap
    // estimate from the sled's ceiling, the landmarks and relief from the def.
    for (const tag of [
      `${Math.round(lapSeconds(track))} sec lap`,
      `${def.laps.options.join(' / ')} laps`,
      landmarkNames(track).join(' · ') || 'Open snow',
      reliefWord(track),
    ]) {
      const t = el('i');
      t.textContent = tag;
      tags.appendChild(t);
    }
    card.addEventListener('click', () => {
      this.selCourse = def;
      // A course may offer fewer lengths: keep the pick when it still fits.
      if (!def.laps.options.includes(this.selLaps)) this.selLaps = def.laps.def;
      this.cb.onCourse(def.id);
    });
    const ctx = art.getContext('2d') as CanvasRenderingContext2D;
    ctx.scale(CARD_SS, CARD_SS);
    drawCourseThumb(ctx, track, CARD_W, CARD_H);
    return card;
  }

  /** Time of day and weather for the chosen course; optional custom pick. */
  private conditions(panel: HTMLElement): void {
    // Tight rhythm: race length plus the customize columns must fit 960x540.
    panel.classList.add('tight');
    txt(panel, 'h1', null, 'CONDITIONS');
    txt(panel, 'p', 'hint', `Course: ${this.selCourse.name}.`);

    // Race length is always configurable; light and weather are not. A
    // compact row keeps the dialog from scrolling at the 960x540 design size.
    // The lengths belong to the course: a longer one races fewer of them.
    txt(panel, 'h2', null, 'RACE LENGTH');
    const lapRow = el('div', 'btn-row inline');
    panel.appendChild(lapRow);
    for (const laps of this.selCourse.laps.options) {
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
      if (this.customize) this.cb.onPreviewConditions(this.selTime, this.selWeather);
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
          this.cb.onPreviewConditions(this.selTime, this.selWeather);
          this.show('conditions');
        }, t === this.selTime ? 'sel' : '');
        // Swatch from the preset itself: sky behind, workshop window in front,
        // so the chip cannot drift from what the scene draws.
        const b = timeStack.lastElementChild as HTMLElement;
        const p = TIME_PRESETS[t];
        b.style.setProperty('--sky', hex(p.bg));
        b.style.setProperty('--window', hex(p.windowColor));
        b.classList.add('time-btn');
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
          this.cb.onPreviewConditions(this.selTime, this.selWeather);
          this.show('conditions');
        }, w === this.selWeather ? 'sel' : '');
      }
    }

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
      ['Switch camera once you finish', 'Q / E', ', / .'],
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
    // One hint line covers the use key for every row, so the descriptions
    // get the width and the dialog still fits 960x540 without scrolling.
    txt(right, 'p', 'hint',
      this.solo
        ? 'Candy boosts with W; a held item uses with Left Shift.'
        : 'Candy boosts with W or Up; a held item uses with Left Shift (P1) or Enter (P2).');
    const pt = el('table', 'controls');
    right.appendChild(pt);
    const phead = pt.createTHead().insertRow();
    for (const t of ['Pickup', 'What it does']) th(phead, t);
    const prows: Array<[string, string]> = [
      ['Candy discs', 'Spend 3 peppermints for a speed burst.'],
      ['Puff', 'Behind your sled; the first rival through it slows.'],
      ['Shield', 'Blocks one puff for five seconds.'],
      ['Sling', 'Lob ahead: bounces once, then bursts; hits slow rivals.'],
      ['Cookie', 'Fan of three cookies behind you; one slips a rival wide.'],
      ['Holly', 'Deep snow at racing speed for three seconds.'],
      ['Bell', 'A pulse nudges nearby rivals outward once.'],
    ];
    const pbody = pt.createTBody();
    for (const [a, what] of prows) {
      const row = pbody.insertRow();
      td(row, a);
      td(row, what);
    }
    txt(
      panel,
      'p',
      'hint',
      this.solo
        ? 'Auto-accelerate is on. Braking tightens your turn. The arrow keys work in Solo too. Roaming coins and presents appear at random places on the course.'
        : 'Auto-accelerate is on. Braking tightens your turn. Roaming coins and presents appear at random places on the course.',
    );
    // Side by side: stacked, the two buttons pushed Back below the fold.
    const btns = el('div', 'btn-row inline');
    panel.appendChild(btns);
    button(btns, 'Start Race', () => this.cb.onStart(), 'primary');
    button(btns, 'Back', () => this.cb.onBack());
  }

  private scores(panel: HTMLElement): void {
    // Eight columns of record: wide enough that the table never scrolls
    // sideways, which the plain panel width would cause.
    panel.classList.add('wide');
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
      for (const t of ['Points', 'Racer', 'Slot', 'Mode', 'Course', 'Laps', 'Place', 'Date']) {
        th(head, t);
      }
      const body = table.createTBody();
      for (const r of records) {
        const row = body.insertRow();
        td(row, String(r.points));
        td(row, characterById(r.character).name);
        td(row, `P${r.slot + 1}`);
        td(row, r.mode === 'coop' ? 'Two Players' : 'Solo');
        // Records written before courses existed name no course, and the only
        // course then was the first in the catalogue.
        td(row, trackById(r.track ?? '')?.name ?? TRACKS[0].name);
        td(row, String(r.laps));
        td(row, ordinal(r.place));
        // Short date: eight columns have to fit 960x540, and seconds were
        // never worth a column's width.
        td(row, new Date(r.date).toLocaleString([], {
          year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
        }));
      }
    }
    const btns = el('div', 'btn-row');
    panel.appendChild(btns);
    button(btns, 'Back', () => this.cb.onBack());
  }

  private about(panel: HTMLElement): void {
    txt(panel, 'h1', null, 'ABOUT');
    const cred = el('p');
    cred.append('Concept and direction: ');
    const link = el('a');
    link.href = 'https://github.com/llupin4';
    link.target = '_blank';
    link.rel = 'noopener';
    link.textContent = CREATOR;
    cred.append(link, '.');
    panel.appendChild(cred);
    txt(panel, 'p', null,
      'Implementation: unsloth/Qwen4-35B-A3B-GGUF (UD-Q4_K_XL) via Pi on llama-server.');
    txt(panel, 'p', null, 'Third-party assets: none — every sprite, sound and drift is generated in code.');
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

function hex(n: number): string {
  return `#${n.toString(16).padStart(6, '0')}`;
}

function ordinal(n: number): string {
  const suffix = n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th';
  return `${n}${suffix}`;
}