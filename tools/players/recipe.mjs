import {writeFileSync} from 'node:fs';
const solid = (color, color2 = color) => ({pattern: 'solid', color, color2});
const man = {gender: 1, eyes: 'darkbrown', outfit: 'none', expression: 'neutral', faceShapes: false, speechShapes: false, hairTint: '#17110d', hairColor: '#17110d', beardColor: '#17110d', restPose: 'T'};
const P = {
  batter: {...man, name: 'Batter', age: .47, muscle: .54, weight: .46, height: .56, african: .08, asian: .42, caucasian: .5, hair: 'short02', facialHair: 'stubble', top: 'school_shirt', bottom: 'uniform_trousers', shoes: 'shoes05', accessories: [], garmentStyles: {school_shirt: solid('#12386b', '#f2c230'), uniform_trousers: solid('#1a2f52')}},
  bowler: {...man, name: 'Bowler', age: .45, muscle: .56, weight: .42, height: .66, african: .1, asian: .42, caucasian: .48, hair: 'short04', facialHair: 'none', top: 'school_shirt', bottom: 'uniform_trousers', shoes: 'shoes05', accessories: [], garmentStyles: {school_shirt: solid('#a8232b', '#f4f4f0'), uniform_trousers: solid('#7d1a21')}},
  umpire: {...man, name: 'Umpire', age: .62, muscle: .46, weight: .56, height: .5, african: .08, asian: .44, caucasian: .48, hair: 'short01', facialHair: 'none', hat: 'fedora01', top: 'school_shirt', bottom: 'uniform_trousers', shoes: 'shoes04', accessories: [], garmentStyles: {school_shirt: solid('#f4f4f0'), uniform_trousers: solid('#1d2126')}},
};
for (const [k, v] of Object.entries(P)) writeFileSync(`${k}.json`, JSON.stringify(v));
