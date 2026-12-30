// The flow of a game: ready, ball, result, replay, next. It joins rules, physics, players and camera, and tells the app what happened.
import * as THREE from 'three';
import {Batter, Bowler, Umpire, RUNUP} from './people.js';
import {makeWorld, bowl, makeDelivery} from './physics.js';
import {makeFielder} from './fielder.js';
import {Court, Wickets, Ball, live} from './scene.js';
import {Director} from './camera.js';
import {newSolo as newInnings, tally, judgeTiming, MODES} from './scoring.js';
import {KITS, BATS} from './career.js';
import {LEVELS, TIMING, QUALITY} from './config.js';

const REST = {6: 2.3, 4: 1.9}, SHIRT = {shirt: 0x09346b, side: 0x12386b, legs: 0x122a50, dark: 0x102548, trim: 0xf2c230};
const shade = c => (c >> 16) * .88 << 16 | (c >> 8 & 255) * .88 << 8 | (c & 255) * .88;
export class Match {
  // tell(kind, detail) reports sounds and results.
  constructor(renderer, assets, info, tell, quality = QUALITY.medium, random = Math.random) {
    renderer.toneMapping = THREE.CustomToneMapping;
    this.renderer = renderer; this.tell = tell; this.random = random; this.now = 0; this.clock = -9; this.world = makeWorld(info.court); this.replays = true; this.practice = {type: null};
    const scene = this.scene = new THREE.Scene(); scene.matrixWorldAutoUpdate = true; this.court = new Court(scene, assets, info.court, quality); this.view = new Director();
    const man = (Kind, k) => { const m = new Kind(info[k], assets.data[k], assets.maps[k], quality); scene.add(live(m.rig.mesh)); return m; };
    this.batter = man(Batter, 'batter'); scene.add(live(this.batter.bat)); this.bowler = man(Bowler, 'bowler'); this.umpire = man(Umpire, 'umpire'); this.wickets = new Wickets(scene); this.ball = new Ball(scene);
    renderer.autoClear = true; this.phase = 'menu'; this.innings = newInnings(); this.standBy();
  }
  wear(kit, bat) { const k = KITS[kit] || KITS.campus; this.batter.rig.paint({[SHIRT.shirt]: k.shirt, [0x12386b]: k.side, [SHIRT.legs]: k.legs, [SHIRT.dark]: shade(k.legs), [SHIRT.trim]: k.trim}); this.batter.bat.paint(BATS[bat] || BATS.classic); }
  standBy() { this.delivery = this.fielder = null; this.sign = null; this.done = 0; this.wickets.reset(); this.ball.clear(); this.slow = 1; }
  start({mode = 'six', level = 'beginner', overs} = {}) { this.level = LEVELS[level]; this.rules = MODES[mode].rules; this.innings = newInnings(mode, level); this.tell('innings', this.innings); this.next(1.3); }
  stop() { this.standBy(); this.phase = 'menu'; this.view.cut = true; this.clock = -9; }
  next(wait) {
    this.standBy(); this.phase = 'ready'; this.view.cut = true; this.clock = -RUNUP - wait; this.thrown = bowl(this.random, {level: this.level, type: this.innings.mode === 'practice' ? this.practice.type : null, quick: this.innings.mode === 'six' ? Math.min(.14, this.innings.sixes * .015) : 0}); this.tell('ready');
  }
  swing(shot) { const d = this.delivery; if (this.phase !== 'ball' || !d || !d.swing(shot)) return false; this.tell('swing'); return true; }
  release(random) { this.fielder = makeFielder(this.world, this.level.field, random); this.delivery = makeDelivery(this.world, this.thrown, {rules: this.rules, level: this.level, field: this.fielder}); }
  update(dt) {
    dt = Math.min(dt, .05); this.now += dt; this.slow += ((this.phase === 'replay' ? this.pace : 1) - this.slow) * Math.min(1, dt * 6); const play = dt * this.slow;
    if (this.phase !== 'menu' && this.phase !== 'over') this.clock += play; let step = play;
    if (this.phase === 'ready' && this.clock >= 0) { this.release(this.random); this.phase = 'ball'; this.tell('bowled', this.thrown); step = this.clock; }
    if (this.phase === 'replay' && !this.delivery && this.clock >= 0) { this.release(() => this.tape.luck); step = this.clock; }
    const d = this.delivery;
    if (d) {
      if (this.phase === 'replay' && d.swungAt === null && this.tape.at !== null && d.time + step >= this.tape.at) d.swing(this.tape.shot, this.tape.at);
      const events = d.step(step); for (const e of events) this.react(e);
    }
    this.draw(dt, play); this.flow(dt);
  }
  flow() {
    const since = this.now - this.done;
    if (this.phase === 'result' && since > this.wait) { if (this.replays && this.tape) this.replay(); else this.go(); }
    else if (this.phase === 'replay' && this.delivery && this.delivery.time > this.tape.until) this.go();
  }
  go() { this.tape = null; if (this.innings.over) { this.standBy(); this.phase = 'over'; this.view.cut = true; this.clock = -9; this.tell('over', this.innings); } else this.next(this.innings.mode === 'practice' ? .1 : .35); }
  skip() { if (this.phase === 'replay' || this.phase === 'result' && this.now - this.done > .6) this.go(); }
  // The same ball again, slower and from the side. Physics repeats exactly, so only the inputs are stored.
  replay() { const t = this.tape; this.standBy(); this.phase = 'replay'; this.shot = t.kind; this.pace = t.kind === 'catch' ? .5 : .32; this.slow = 1; this.view.cut = true; this.tell('replay'); this.release(() => t.luck); this.clock = 0; const d = this.delivery; while (d.time < t.from) { if (d.swungAt === null && t.at !== null && d.time >= t.at - .01) d.swing(t.shot, t.at); d.step(1 / 60); } this.clock = d.time; this.slow = this.pace; }
  react(e) {
    const d = this.delivery, again = this.phase === 'replay';
    if (e.kind === 'ground') { if (e.force > 2.5 && e.at) this.ball.puff(e.at, e.force); if (e.force > 1) this.tell('bounce', e); }
    else if (e.kind === 'wall') this.tell('wall', e);
    else if (e.kind === 'bat') { this.tell(e.edged ? 'edge' : 'bat', e); if (!again) this.view.bump(e.force / 45); }
    if (e.kind !== 'result') return;
    if (d.bowled) { this.wickets.break(d.ball.p[0]); this.tell('stumps'); } if (d.caught) this.tell('catch'); if (again) return;
    const error = d.early === null ? null : d.early * this.level.assist, timing = d.plan?.defend && d.hit ? 'DEFENDED' : judgeTiming(error, d.hit, TIMING), was = this.innings; this.innings = tally(was, d.result);
    const t = {...was.timing}; if (d.plan) t[!d.hit ? 'missed' : timing === 'PERFECT!' ? 'perfect' : timing === 'GOOD TIMING' || timing === 'DEFENDED' ? 'good' : 'poor']++; this.innings.timing = t;
    this.phase = 'result'; this.done = this.now; const {runs, kind} = d.result; this.sign = runs === 6 ? 'six' : runs === 4 ? 'four' : kind === 'wide' ? 'wide' : this.innings.wickets > was.wickets ? 'out' : null;
    this.wait = REST[runs] || (kind === 'out' ? 1.9 : 1.15); const at = d.swungAt, seen = kind === 'out' && d.result.how !== 'side' || runs === 6;
    this.tape = seen && was.mode !== 'practice' ? {kind: d.caught ? 'catch' : 'bat', shot: d.shot, at, luck: this.fielder.luck ?? .5, from: d.caught ? Math.max(d.hitAt, d.time - .9) : d.bowled ? d.time - .35 : d.hitAt - .24, until: d.caught ? d.time + .45 : d.bowled ? d.time + .45 : d.hitAt + .62} : null;
    this.tell('result', {...d.result, innings: this.innings, lost: this.sign === 'out', timing, error, shot: d.plan?.name || 'No shot', hit: d.hit && {speed: d.hit.speed * 3.6, angle: d.hit.angle * 57.3, middle: d.hit.middle, distance: runs === 6 && !d.glass ? Math.max(d.hit.carry, 23) : d.far, dropped: !!this.fielder.dropped}, thrown: this.thrown});
  }
  draw(dt, play) {
    const d = this.delivery, p = d?.ball.p, active = this.phase === 'ball' || this.phase === 'replay' || this.phase === 'result', watch = p && (p[2] < .3 || d.hit) && active ? p : [.4, 1.7, -18.5];
    this.bowler.update(this.now, play, this.phase === 'menu' || this.phase === 'over' ? -9 : this.clock, {watch: p && this.clock > .5 ? p : [0, 1, 0], field: d?.hit ? this.fielder : null, delivery: d});
    this.batter.update(this.now, play, {ready: this.phase === 'ready' && this.clock > -.8 || !!d && !d.result && this.phase !== 'result', delivery: d, watch}); this.umpire.update(this.now, dt, this.phase === 'result' && this.now - this.done > .3 ? this.sign : null);
    this.wickets.update(play); if (d) this.ball.place(d.held ? this.bowler.palms() : p, d.ball.spin, play, this.view.eye, !d.held); else this.ball.place(this.bowler.hand(), null, dt, this.view.eye, false);
    if (d?.hit && !d.held && d.ball.rolling) this.tell('roll', Math.hypot(d.ball.v[0], d.ball.v[2]));
    this.view.update(dt, this); for (const m of this.court.back) m.visible = this.view.eye.z < .9;
    this.court.shadows(this.renderer, this.scene, this.now); this.renderer.setClearColor('#8aa3ab', 1); this.renderer.render(this.scene, this.view.camera);
  }
}
