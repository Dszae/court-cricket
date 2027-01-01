// The flow of a game. It joins rules, physics, players and camera, and tells the app what happened.
// phase: menu, intro, choose (who bowls), aim (where to bowl), ready (run-up), ball, result, replay, break (between innings), over.
import * as THREE from 'three';
import {Batter, Bowler, Umpire, RUNUP, dress, gear} from './people.js';
import {makeWorld, bowl, makeDelivery, clamp, STEP} from './physics.js';
import {makeFielder} from './fielder.js';
import {makeTeam, RUNWAY} from './team.js';
import {seeded, daring, chooseShot, chooseBowler, chooseBall} from './brain.js';
import {GLOVE, BLADE_ON, blow} from './wicket.js';
import {Court, Wickets, Ball, Contact, live} from './scene.js';
import {openGlow} from './glow.js';
import {Director, TOUR_TIME} from './camera.js';
import {newSolo, tally, tick, judgeTiming, chaseTarget, MODES} from './scoring.js';
import {RULES, newMatch, current, replace, changeBowler, canBowl, apply, advance} from './rules.js';
import {TIMES, later} from './light.js';
import {KITS, BATS, SKINS} from './career.js';
import {BALL, LEVELS, UMPIRE, TIMING, QUALITY, STYLES, DELIVERIES} from './config.js';

const REST = {6: 2.3, 4: 1.9}, TONES = [SKINS.a.tint, SKINS.b.tint, SKINS.c.tint], NEAR = [-.56, -1.0];
const turnTo = (from, to, most) => from + clamp((to - from + 9.4248) % 6.2832 - 3.1416, -most, most), tone = name => TONES[[...name].reduce((s, c) => s + c.charCodeAt(0), 0) % 3];
// How well the ball was let go. The best moment is a tenth of a second before release; after the line it is a no-ball.
export const LETGO = -.1;
export function judgeRelease(tap) {
  if (tap === null) return {name: 'No release', wild: 2.4, noball: false, pace: .95}; const e = tap - LETGO, a = Math.abs(e); if (e > .07) return {name: 'Over the line', wild: 1.2, noball: true, pace: 1};
  return a < .03 ? {name: 'Perfect release', wild: .25, noball: false, pace: 1.04} : a < .08 ? {name: 'Good release', wild: .7, noball: false, pace: 1.01} : {name: 'Early release', wild: Math.min(2.6, .9 + a * 4), noball: false, pace: .97};
}

export class Match {
  // tell(kind, detail) reports sounds and results.
  constructor(renderer, assets, info, tell, quality = QUALITY.medium, random = Math.random) {
    this.renderer = renderer; this.tell = tell; this.random = random; this.now = 0; this.clock = -9; this.world = makeWorld({...info.court, people: [UMPIRE]}); this.replays = true; this.practice = {type: null}; this.light = 'afternoon'; this.manual = false; this.me = {kit: 'campus', bat: 'classic', skin: 'a'};
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.info.autoReset = false; const scene = this.scene = new THREE.Scene(); scene.matrixWorldAutoUpdate = true; this.court = new Court(scene, assets, info.court, quality); this.view = new Director(); this.glow = openGlow(renderer, scene, this.view.camera, quality);
    const man = (Kind, body, options) => { const m = new Kind(info[body], assets.data[body], [assets.maps[body], assets.maps[body + 'Relief'], assets.maps], quality, options); m.body = body; m.yaw = 0; scene.add(live(m.rig.mesh)); return m; };
    this.batter = man(Batter, 'batter'); this.runner = man(Batter, 'batter'); scene.add(live(this.batter.bat), live(this.runner.bat));
    this.bowler = man(Bowler, 'bowler'); this.men = [this.bowler, man(Bowler, 'batter', {dress: gear}), man(Bowler, 'bowler', {like: this.bowler.rig}), man(Bowler, 'umpire'), man(Bowler, 'bowler', {like: this.bowler.rig})]; this.umpire = man(Umpire, 'umpire');
    // Only the bowler's file has running and cheering in it. All bodies share one skeleton, so the others borrow them.
    for (const m of [this.batter, this.runner, ...this.men]) if (!m.rig.clips.run) m.rig.clips = {...this.bowler.rig.clips, idle: m.rig.clips.idle};
    this.wickets = new Wickets(scene); this.ball = new Ball(scene, assets.maps); this.court.tinted.push(this.ball.puffs.material, this.ball.smear.material, this.ball.marks.material); this.contact = new Contact(scene, 20);
    this.mark = new THREE.Mesh(new THREE.RingGeometry(.13, .2, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({color: '#f2c230', transparent: true, opacity: .9, depthWrite: false})); this.mark.renderOrder = 2; scene.add(this.mark); this.ray = new THREE.Raycaster();
    renderer.autoClear = true; this.phase = 'menu'; this.innings = newSolo(); this.kind = 'solo'; this.standBy(); this.clothe();
  }
  get mine() { return this.kind === 'solo' || this.game.batting[this.game.batting.length - 1] === 0; }       // the player's side is batting
  get bowling() { return !this.mine; }
  wear(me) { Object.assign(this.me, me); this.clothe(); }
  clothe() {
    const {kit, bat, skin} = this.me, my = KITS[kit] || KITS.campus, shade = (SKINS[skin] || SKINS.a).tint, wood = b => BATS[b] || BATS.classic;
    if (this.kind === 'solo') { dress(this.batter.rig, 'batter', my, shade); this.batter.bat.paint(wood(bat)); dress(this.bowler.rig, 'bowler', kit === 'red' ? KITS.whites : KITS.red); return; }
    const [us, them] = this.game.teams.map((t, i) => i ? KITS[t.kit === kit ? kit === 'whites' ? 'red' : 'whites' : t.kit] || KITS.red : my), s = this.innings, hero = this.game.teams[0].players[0].name, skinOf = (name, ours) => ours && name === hero ? shade : tone(name);
    for (const [m, i] of [[this.batter, s.striker], [this.runner, s.other]]) { dress(m.rig, 'batter', this.mine ? us : them, skinOf(s.batters[i].name, this.mine)); m.bat.paint(wood(this.mine ? bat : 'classic')); }
    const field = this.mine ? them : us, names = this.names(); for (const i of [0, 1, 3]) dress(this.men[i].rig, this.men[i].body, field, skinOf(names[i], !this.mine));
  }
  names() { const s = this.innings, b = s.bowlers, i = s.bowler ?? (s.last === 0 ? 2 : 0); return [b[i].name, b[1].name, ...b.filter((_, k) => k !== 1 && k !== i).map(x => x.name)]; }

  lit(light) { this.light = light; if (this.phase === 'menu') this.standBy(); }
  standBy() {
    for (const m of [this.batter, this.runner, ...this.men]) m.rig.settle();
    this.delivery = this.fielder = this.up = null; this.sign = this.star = null; this.done = this.now; this.wickets.reset(); this.ball.clear(); this.slow = 1; this.fell = false; this.stepped = false; this.act = 0; for (const m of [this.batter, this.runner, ...this.men]) { m.state = null; m.last = null; }
    const all = this.kind === 'match' && this.phase !== 'menu'; for (const [i, m] of this.men.entries()) if (i) m.rig.mesh.visible = all; this.runner.rig.mesh.visible = this.runner.bat.visible = all; this.mark.visible = false;
    const balls = this.kind === 'match' ? this.game.innings.reduce((s, i) => s + i.balls, 0) : this.innings.balls; this.court.at(this.light === 'moving' ? later(TIMES.afternoon[1], balls) : (TIMES[this.light] || TIMES.afternoon)[1]);
  }
  // solo: {mode, level}. A match also takes teams [mine, theirs], overs, rules (campus or standard) and first (0 if the player's side bats). game: a saved match to carry on with.
  start({mode = 'six', level = 'beginner', overs = 2, rules = 'campus', teams, first = 0, light, game} = {}) {
    if (light) this.light = light;
    this.level = LEVELS[level]; this.mode = mode; this.kind = MODES[mode].kind; this.levelName = level; this.seen = []; this.ball.wipe(); this.tape = null; this.spot = null;
    if (this.kind === 'solo') { this.rules = MODES[mode].rules; this.innings = newSolo(mode, level); this.game = null; this.clothe(); this.score(); return this.next(1.3); }
    this.rules = RULES[rules].rules; this.game = game || newMatch(teams, {rules: this.rules, overs, first, target: mode === 'match' ? chaseTarget(overs, level, this.random) : null}); this.innings = current(this.game); this.clothe(); this.score();
    this.phase = 'intro'; this.standBy(); this.view.cut = true; this.clock = -9; this.tell('intro', this.game);
  }
  score() { this.tell('score', {innings: this.innings, game: this.kind === 'match' ? this.game : null, mine: this.mine}); }
  stop() { this.phase = 'menu'; this.kind = 'solo'; this.standBy(); this.clothe(); this.view.cut = true; this.clock = -9; }

  // ---- Between balls ----
  next(wait) {
    this.tape = null; this.phase = 'ready'; let s = this.innings;
    if (this.kind === 'solo') { if (s.over) return this.finish(); const type = this.mode === 'practice' ? this.practice.type : null; this.standBy(); this.tape = this.newTape({thrown: bowl(this.random, {level: this.level, type, quick: this.mode === 'six' ? Math.min(.14, s.sixes * .015) : 0})}); this.fielder = this.side(this.tape); return this.run(wait); }
    if (s.over) {
      this.game = advance(this.game); if (this.game.result) return this.finish(); this.innings = current(this.game); this.seen = []; this.phase = 'break'; this.ball.wipe(); this.standBy(); this.clothe(); this.view.cut = true; this.clock = -9; this.score(); return this.tell('break', this.game);
    }
    if (s.bowler === null) {
      if (this.bowling) { this.phase = 'choose'; this.standBy(); this.view.cut = true; this.clock = -9; return this.tell('choose', s.bowlers.map((b, i) => ({...b, i, can: canBowl(s, i), kind: STYLES[b.style]?.name})).filter(b => b.style)); }
      this.take(chooseBowler(s, this.random)); s = this.innings;
    }
    this.clothe(); if (this.bowling) return this.aim();
    const {mix, noball, wild} = chooseBall(s.bowlers[s.bowler].style, this.level, this.random), late = s.balls > s.overs * s.rules.balls * .6, setting = late ? 'defend' : s.wickets < 2 && this.random() < .35 ? 'attack' : 'balanced';
    this.standBy(); this.tape = this.newTape({thrown: bowl(this.random, {level: this.level, mix, wild}), noball, setting}); this.fielder = this.side(this.tape); this.run(wait);
  }
  take(i) { this.innings = changeBowler(this.innings, i); this.game = replace(this.game, this.innings); this.score(); }
  choose(i) { if (this.phase === 'choose' && canBowl(this.innings, i)) { this.take(i); this.next(.2); } }
  resume() { if (this.phase === 'break') this.next(1.3); }
  run(wait) { this.phase = 'ready'; this.view.cut = true; this.clock = -RUNUP - wait; this.tell('ready', {bowling: this.bowling, free: !!this.innings.freeHit}); }
  finish() { this.phase = 'over'; this.standBy(); this.view.cut = true; this.clock = -9; this.tell('over', {innings: this.innings, game: this.kind === 'match' ? this.game : null, mode: this.mode, level: this.levelName}); }

  // ---- The player bowls ----
  aim() {
    this.phase = 'aim'; this.standBy(); this.view.cut = true; this.clock = -9; const style = this.innings.bowlers[this.innings.bowler].style, types = Object.keys(STYLES[style].mix); this.setting ??= 'balanced'; if (!types.includes(this.type)) this.pick(types[0]); else this.show();
    this.placeField(this.setting); this.tell('aim', {types, type: this.type, setting: this.setting, bowler: this.innings.bowlers[this.innings.bowler], free: this.innings.freeHit});
  }
  pick(type) { this.type = type; const d = DELIVERIES[type]; this.spot = {x: (d.line[0] + d.line[1]) / 2, length: d.length ? (d.length[0] + d.length[1]) / 2 : 1}; this.show(); }
  placeField(setting) { this.setting = setting; this.fielder = this.side({names: this.names(), setting, seed: 1, rules: this.rules, auto: true}); }
  show() { this.mark.visible = true; this.mark.position.set(this.spot.x, .02, -this.spot.length); }
  // x, y: a touch, -1 to 1 across the view. Moves the mark to that point of the pitch.
  point(x, y) { if (this.phase !== 'aim') return; this.ray.setFromCamera(new THREE.Vector2(x, y), this.view.camera); const {origin: o, direction: d} = this.ray.ray; if (d.y > -.01) return; const k = -o.y / d.y; this.spot = {x: clamp(o.x + d.x * k, -.95, .95), length: clamp(-(o.z + d.z * k), .4, 10.5)}; this.show(); }
  bowl() { if (this.phase !== 'aim') return; this.tap = null; this.run(.15); this.tell('runup', RUNUP + .15); }
  letGo() { if (this.phase !== 'ready' || !this.bowling || this.tap !== null || this.clock < -RUNUP) return; this.tap = this.clock; this.tell('letgo', {...judgeRelease(this.tap), at: this.tap}); }
  thrownByPlayer() { const r = judgeRelease(this.tap), thrown = bowl(this.random, {level: {...this.level, scatter: .75, pace: this.level.pace * r.pace}, type: this.type, spot: this.spot, wild: r.wild}); return this.newTape({thrown, noball: r.noball, setting: this.setting}); }

  // ---- One ball ----
  // A ball follows entirely from its tape: the ball as bowled, a number for the fielders' luck, and what the batters did and when. Playing the tape again gives the same ball.
  newTape(o) { const team = this.kind === 'match'; return {seed: Math.floor(this.random() * 2147483646), rules: this.rules, free: team && this.innings.freeHit, names: team ? this.names() : null, auto: !(this.mine && this.manual), noball: false, acts: [], ...o}; }
  side(t) { const random = seeded(t.seed); return t.names ? makeTeam(this.world, {skill: this.level.field, random, setting: t.setting, names: t.names, auto: t.auto, rules: t.rules}) : makeFielder(this.world, this.level.field, random); }
  release(t) { this.fielder = this.side(t); this.act = 0; this.delivery = makeDelivery(this.world, t.thrown, {rules: t.rules, level: this.level, field: this.fielder, noball: t.noball, free: t.free}); }
  do(act) { const d = this.delivery; if (this.phase !== 'replay') this.tape.acts.push({...act, time: d.time}); return act.kind === 'swing' ? d.swing(act.shot, act.at) : act.kind === 'step' ? d.stepOut() : this.fielder.call(act.yes); }
  swing(shot) { const d = this.delivery; if (this.phase !== 'ball' || !this.mine || !d || d.swungAt !== null) return false; if (!d.swing(shot)) return false; this.tape.acts.push({kind: 'swing', shot, at: d.swungAt, time: d.time}); this.tell('swing'); return true; }
  stepOut() { if (this.mine && this.phase === 'ready') { this.stepped = !this.stepped; return this.stepped; } return false; }
  call(yes) { if (this.phase === 'ball' && this.mine && this.fielder?.team && this.delivery.live !== null && !this.delivery.result) this.do({kind: 'call', yes}); }
  play(dt) {
    const d = this.delivery, t = this.tape, again = this.phase === 'replay';
    for (let left = dt; left > 1e-9;) {
      const part = Math.min(left, STEP); left -= part;
      if (again) while (this.act < t.acts.length && d.time >= t.acts[this.act].time - 1e-9) this.do(t.acts[this.act++]);
      else if (t.pick && d.swungAt === null && d.time >= t.pick.at) { this.do({kind: 'swing', shot: t.pick.shot, at: t.pick.at}); this.tell('swing'); t.pick = null; }
      for (const e of d.step(part)) this.react(e); if (this.delivery !== d) return;
      if (d.broken && !this.fell) { this.fell = true; this.wickets.strike(0, d.smash || blow(BLADE_ON, 1)); this.broke = {at: d.time, end: 'near'}; this.tell('stumps', this.ear(d.ball.p)); }
    }
  }
  update(dt) {
    dt = Math.min(dt, .05); this.now += dt;       // only replays run slow
    this.slow += ((this.phase === 'replay' ? this.pace : 1) - this.slow) * Math.min(1, dt * 6); const play = dt * this.slow; let step = play;
    if (this.phase === 'ready' || this.phase === 'ball' || this.phase === 'result' || this.phase === 'replay') this.clock += play;
    if (this.mode === 'time' && this.kind === 'solo' && !this.up && ['ready', 'ball', 'result'].includes(this.phase)) { const was = Math.ceil(this.innings.seconds); this.innings = tick(this.innings, dt, this.phase === 'ball'); if (Math.ceil(this.innings.seconds) !== was) this.score(); if (this.innings.over && this.phase === 'ready') return this.finish(); }
    if (this.phase === 'ready' && this.clock >= 0) {
      if (this.bowling) this.tape = this.thrownByPlayer(); const t = this.tape; this.release(t); this.phase = 'ball'; this.broke = null;
      if (this.mine) { if (this.stepped) this.do({kind: 'step'}); } else { const s = this.innings, pick = chooseShot(t.thrown, {level: this.level, go: daring(s, this.level), men: this.fielder.men, seen: this.seen, random: this.random}); if (pick?.charge) this.do({kind: 'step'}); t.pick = pick; }
      this.seen = [...(this.seen || []), t.thrown.pace].slice(-3); this.tell('bowled', {...t.thrown, noball: t.noball}); step = this.clock;
    }
    if (this.delivery) this.play(step); if (this.up && this.down(this.delivery)) this.settle(this.delivery);
    this.between(() => this.draw(dt, play)); this.flow();
  }
  // A six is called only once the ball has come down: on the ground, in somebody's hands or behind the front wall. The clock waits for it too.
  down(d) { const [, y, z] = d.ball.p; return d.held || d.ball.rolling || d.ball.bounces > this.up.bounces || z < -27.2 && y < 1.9 || d.time - this.up.at > 6; }
  // After a boundary the picture stays until the ball has come to rest, is in somebody's hands or has dropped behind the front wall. Not on the clock, where waiting costs runs.
  linger(since) {
    const d = this.delivery, [, y, z] = d.ball.p; if (!d.result?.boundary || this.mode === 'time' || since > 4 || d.held || z < -27.2 && y < 1.9 || d.ball.rolling && Math.hypot(d.ball.v[0], d.ball.v[2]) < .6) return;
    if (this.star) { this.star.after = Math.max(this.star.after, since + .2); this.wait = this.star.after + 1.9; } else this.wait = Math.max(this.wait, since + .5);
  }
  flow() {
    const since = this.now - this.done; if (this.phase === 'result') this.linger(since);
    if (this.phase === 'intro' && since > TOUR_TIME) this.next(1.2);
    else if (this.phase === 'result' && since > this.wait) { if (this.replays && this.tape?.kind) this.replay(); else this.go(); }
    else if (this.phase === 'replay' && this.delivery && this.delivery.time > this.tape.until) this.go();
  }
  go() { this.next(this.mode === 'practice' ? .1 : .35); }
  skip() { if (this.phase === 'intro') this.next(1); else if (this.phase === 'replay' || this.phase === 'result' && this.now - this.done > .6) this.go(); }
  // The same ball again, slower and from another side.
  replay() { const t = this.tape; this.phase = 'replay'; this.standBy(); this.shot = t.kind; this.pace = t.kind === 'bat' ? .32 : .5; this.view.cut = true; this.tell('replay'); this.release(t); while (this.delivery.time < t.from) this.play(1 / 60); this.clock = this.delivery.time; this.slow = this.pace; }

  // Where a sound comes from as the camera hears it: metres to its right, and metres away.
  ear(p) { const {eye, look} = this.view, dx = p[0] - eye.x, dz = p[2] - eye.z, l = Math.hypot(look.x - eye.x, look.z - eye.z) || 1; return {x: (dz * (look.x - eye.x) - dx * (look.z - eye.z)) / l, away: Math.hypot(dx, p[1] - eye.y, dz)}; }
  react(e) {
    const d = this.delivery, again = this.phase === 'replay', {x, away} = this.ear(d.ball.p);
    if (e.kind === 'ground') { if (e.force > 2.5 && e.at) { this.ball.puff(e.at, e.force); if (!again) this.ball.mark(e.at, d.ball.v, e.force); } if (e.force > 1) this.tell('bounce', {...e, x, away}); }
    else if (e.kind === 'wall') this.tell(e.what === 'rim' ? 'rim' : e.what === 'person' ? 'body' : 'wall', {...e, x, away});
    else if (e.kind === 'bat') { this.tell(e.edged ? 'edge' : 'bat', {...e, x, away}); if (!again) this.view.bump(e.force / 45); }
    else if (e.kind === 'body') this.tell('body', {...e, x, away}); else if (e.kind === 'throw') this.tell('throw', {x, away}); else if (e.kind === 'gather') this.tell('catch', {x, away, soft: !d.caught}); else if (e.kind === 'drop') this.tell('drop', {x, away});
    else if (e.kind === 'stumps') { const far = e.end === 'far'; this.wickets.strike(far ? 1 : 0, e.hits || blow(GLOVE, far ? -1 : 1)); if (e.stray) return this.tell('stumps', {x, away}); this.fell = true; if (!this.broke || this.fielder.out) this.broke = {at: d.time, end: e.end}; this.tell('stumps', {x, away}); }
    if (e.kind === 'result' && !again) { if (d.result.boundary && d.result.runs === 6) this.up = {at: d.time, bounces: d.ball.bounces}; else this.settle(d); }
  }
  settle(d) {
    this.up = null;
    const was = this.innings, r = d.result, team = this.fielder.team ? this.fielder : null, error = d.early === null ? null : d.early * this.level.assist, timing = d.plan?.defend && d.hit ? 'DEFENDED' : judgeTiming(error, d.hit, TIMING);
    if (this.kind === 'solo') this.innings = tally(was, r); else { this.innings = apply(was, r); this.game = replace(this.game, this.innings); }
    if (d.plan && this.mine) { const t = {...was.timing}; t[!d.hit ? 'missed' : timing === 'PERFECT!' ? 'perfect' : timing === 'GOOD TIMING' || timing === 'DEFENDED' ? 'good' : 'poor']++; this.innings.timing = t; if (this.kind === 'match') this.game = replace(this.game, this.innings); }
    const lost = this.innings.wickets > was.wickets, {runs} = r, six = r.boundary && runs === 6 || this.kind === 'solo' && runs === 6, extra = r.noball ? 'noball' : r.wide || r.kind === 'wide' ? 'wide' : null;
    this.phase = 'result'; this.done = this.now; this.how = r.how; this.sign = lost ? 'out' : extra || (six ? 'six' : runs === 4 ? 'four' : r.from === 'bye' || r.from === 'legBye' ? runs ? 'bye' : null : null); this.out = lost ? r.out?.who || 'striker' : null;
    const before = was.batters?.[was.striker], after = before && this.innings.batters[was.striker], fifty = !!after && Math.floor(after.runs / 50) > Math.floor(before.runs / 50);
    if (team && lost) { const by = team.men[Math.max(0, team.men.indexOf(team.catcher || team.holder || team.men[0]))], m = this.men[team.men.indexOf(by)]; this.star = {after: 1.1, who: m, at: () => ({x: by.p[0], z: by.p[1], face: by.face})}; } else if (team && (six || fifty)) this.star = {after: 1.5, who: this.batter, at: () => ({x: this.batter.x ?? NEAR[0], z: this.batter.z ?? NEAR[1], face: this.batter.yaw})};
    this.wait = this.star ? this.star.after + 1.9 : REST[runs] || (lost ? 1.9 : 1.15); const t = this.tape, run = d.result.how === 'runout' || d.result.how === 'stumped';
    if (this.mode !== 'practice' && (lost && r.how !== 'side' || six && d.hit)) Object.assign(t, d.caught ? {kind: 'catch', from: Math.max(d.hitAt, d.time - 1.3), until: d.time + .3} : run && this.broke ? {kind: this.broke.end, from: this.broke.at - .75, until: this.broke.at + .5} : lost ? {kind: 'bat', from: Math.max(0, d.time - .4), until: d.time + .45} : {kind: 'bat', from: d.hitAt - .24, until: d.hitAt + .62});
    this.score(); this.tell('result', {...r, runs: r.runs, innings: this.innings, was, game: this.game, mine: this.mine, lost, six, extra, fifty: fifty && after, timing, error, shot: d.plan?.name || 'No shot', batter: before?.name, bowler: was.bowlers?.[was.bowler]?.name, hit: d.hit && {speed: d.hit.speed * 3.6, angle: d.hit.angle * 57.3, middle: d.hit.middle, along: d.hit.along, side: d.hit.side, edged: d.hit.edged, distance: six && !d.glass ? Math.max(d.hit.carry, 23) : d.far, dropped: !!(this.fielder.dropped || team?.wasDropped())}, thrown: t.thrown});
  }

  // ---- What is seen ----
  // The ball moves in steps of 1/240 s and a frame rarely ends on one, so a fast ball would judder by 10 cm. Draws everything at the frame's own time, except in the moment of the hit, when guessing could put the ball through the bat.
  between(draw) {
    const d = this.delivery, more = d && !d.held ? d.ahead() : 0, s = more ? d.moment() : null; if (!more || !d.hit && s !== null && Math.abs(s) < .03) return draw();
    const {ball, time} = d, p = ball.p; ball.p = p.map((v, i) => v + ball.v[i] * more); ball.p[1] = Math.max(ball.p[1], Math.min(p[1], this.world.floor(p) + BALL.radius)); d.time += more; try { draw(); } finally { ball.p = p; d.time = time; }
  }
  // Where a batter is while he runs. Metres along the run become a place beside the pitch. The rules stop him dead at the crease, his body runs on past it and comes back.
  wander(m, r, x0, watch, now, play) {
    const to = -1.05 - r.at * 1.012, o = m.past ??= {at: 0, v: 0, was: 0, goal: to}, pace = play > 1e-4 ? (to - o.goal) / play : o.was;
    if (m.last === null || Math.abs(to - o.goal) > 1) { o.at = o.v = o.was = 0; } else if (play > 1e-4) { o.v += o.was - pace; o.v -= (o.at * 16 + o.v * 8) * play; o.at += o.v * play; o.was = pace; } o.goal = to;
    const z = to + o.at, x = x0 < -1 ? x0 : -.56 - .44 * clamp(r.at / 2, 0, 1), v = m.last === null || !play ? 0 : Math.min(8, Math.abs(z - m.last) / play); m.last = z; m.v = lerpTo(m.v || 0, v, .35); m.x = x; m.z = z;
    m.yaw = r.dir ? turnTo(m.yaw, r.dir > 0 ? Math.PI : 0, 11 * play) : turnTo(m.yaw, Math.atan2(watch[0] - x, watch[2] - z), 7 * play); m.away(now, play, {x, z, yaw: m.yaw, v: m.v, watch});
  }
  leave(m, now, play) { const since = this.now - this.done, v = since > .9 ? 1.25 * clamp((since - .9) * 2, 0, 1) : 0; m.x ??= NEAR[0]; m.z ??= NEAR[1]; if (since > .7) m.yaw = turnTo(m.yaw, -1.9, 3 * play); m.x += Math.sin(m.yaw) * v * play; m.z += Math.cos(m.yaw) * v * play; m.away(now, play, {x: m.x, z: m.z, yaw: m.yaw, v, mood: 'down'}); }
  draw(dt, play) {
    const d = this.delivery, now = this.now, p = d?.ball.p, team = this.fielder?.team ? this.fielder : null, after = this.phase === 'result', since = now - this.done, active = this.phase === 'ball' || this.phase === 'replay' || after, watch = p && (p[2] < .3 || d.hit) && active ? p : [.4, 1.7, -18.5], idle = !['ready', 'ball', 'result', 'replay'].includes(this.phase);
    const glad = after && this.out && since > .35 ? since - .35 : 0, all = this.runner.rig.mesh.visible, B = this.batter, N = this.runner;
    this.bowler.update(now, play, idle ? -9 : this.clock, {watch: p && this.clock > .5 ? p : [0, 1, 0], field: team ? d && d.live !== null || glad ? team.men[0] : null : d?.hit ? this.fielder : null, delivery: d, glad: team ? glad : 0});
    if (all && team) for (let i = 1; i < 5; i++) { const f = team.men[i], m = this.men[i], calm = f.v < .1 && f.mode !== 'chase' && f.mode !== 'got' && !glad && !(f.threw !== undefined); m.tick = (m.tick || 0) + 1; m.held = (m.held || 0) + play; if (calm && (m.tick + i) % 3 && m.state) continue; m.field(now, m.held, p && this.clock > 0 ? p : [.4, 1.5, -18], f, d, {glad: glad - i * .08, keeper: i === 1}); m.held = 0; }
    // The two batters. The striker's own strokes come from people.js; everything else is running, walking or celebrating.
    const [run, other] = team ? team.runners : [], moved = team && d && d.live !== null && (team.running || team.ran || run.at > .6 && !d.charge || run.dir), raise = after && this.star?.who === B && since > .5;
    if (after && this.out === 'striker' && since > .45) this.leave(B, now, play);
    else if (raise) { B.x ??= NEAR[0]; B.z ??= NEAR[1]; B.yaw = turnTo(B.yaw, 2.4, 6 * play); B.away(now, play, {x: B.x, z: B.z, yaw: B.yaw, mood: 'raise'}); }
    else if (moved) this.wander(B, run, -.56, watch, now, play);
    else { B.x = B.z = undefined; B.yaw = 2.2; B.update(now, play, {ready: this.phase === 'ready' && this.clock > -.8 || !!d && !d.result && !after, delivery: d, watch}); }
    if (all) { if (after && this.out === 'other' && since > .45) this.leave(N, now, play); else { N.yaw = N.last === null ? 0 : N.yaw; this.wander(N, other || {at: RUNWAY, dir: 0}, -1.8, watch[2] < -17 ? [0, 1, 0] : watch, now, play); } }
    this.umpire.update(now, dt, after && since > .3 ? this.sign : null); this.wickets.update(play);
    const has = team && d?.held && team.holder ? this.men[team.men.indexOf(team.holder)] : this.bowler; if (d) this.ball.place(d.held ? has.palms() : p, d.held ? null : d.ball.spin, play, this.view.eye, !d.held, d.ball.v); else this.ball.place(this.bowler.hand(), null, dt, this.view.eye, false);
    if (d && (d.hit || d.live !== null) && !d.held && d.ball.rolling) this.tell('roll', {speed: Math.hypot(d.ball.v[0], d.ball.v[2]), ...this.ear(p)});
    for (const m of [B, N, ...this.men]) if (m.rig.landed) { if (m.rig.mesh.visible && !idle) this.tell('step', this.ear(m.rig.at(m.rig.landed + 'Foot'))); m.rig.landed = null; }
    this.contact.begin(); for (const m of [B, N, ...this.men, this.umpire]) if (m.rig.mesh.visible) for (const side of ['LeftFoot', 'RightFoot']) { const f = m.rig.at(side); f[1] -= m.rig.ankle; this.contact.add(f, .46); } if (d && !d.held) this.contact.ball(p, this.world.floor(p)); this.contact.end();
    this.view.update(dt, this); if (all) { const k = this.men[1].rig.at('Hips'), e = this.view.eye; this.men[1].rig.mesh.visible = !(this.mine && e.z > k[2] && Math.hypot(e.x - k[0], e.z - k[2]) < 5); }       // the keeper would stand right in front of the batting camera
    for (const m of this.court.back) m.visible = this.view.eye.z < .9;
    this.renderer.info.reset(); this.court.prepare(this.renderer, now); this.renderer.setClearColor('#8aa3ab', 1); if (this.glow) this.glow.render(dt, this.view.focus, this.view.focal); else this.renderer.render(this.scene, this.view.camera);
  }
  size(w, h) { this.view.size(w, h); this.glow?.setSize(w, h); }
  dispose() { this.court.dispose(); this.glow?.dispose(); }
}
const lerpTo = (a, b, k) => a + (b - a) * k;
