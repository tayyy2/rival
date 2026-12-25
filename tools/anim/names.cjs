const fs=require('fs');const F='@REPO@/src/game/weapons/attacks.ts';let t=fs.readFileSync(F,'utf8');
const N={ // dash, charged, forward, back, side : [name, arc]
ronin:[['Leaping Split','CHOP'],['Iai Flash','SWEEP'],['Pommel Drive','CHOP'],['Autumn Wave','CHOP'],['Hidden Moon','CUT']],
vanguard:[['Crimson Avalanche','CHOP'],['Red Eclipse','cos(120)'],['Gate Breaker','CHOP'],['Ebb Tide','SWEEP'],['War Banner','SWEEP']],
shinobi:[['Flying Shadow','CHOP'],['Thousand Cuts','SWEEP'],['Smoke Slide','CUT'],['Rising Heel','CHOP'],['Blind Side','CUT']],
valiant:[["Lion's Leap",'CHOP'],['Oath Keeper','CUT'],['Iron Bar','CHOP'],['Parting Edge','SWEEP'],['Crooked Cut','CUT']],
breaker:[['Landslide','CHOP'],['Mountain Mover','SWEEP'],['Bull Rush','CHOP'],['Backhand Bell','SWEEP'],['Wrecking Ball','cos(120)']],
executioner:[['Scaffold Drop','CHOP'],['Final Sentence','SWEEP'],['Haft Ram','CHOP'],['Collar Drag','CUT'],['Grim Round','SWEEP']],
warden:[['Shield Comet','CHOP'],['Olympus Falls','CHOP'],['Kick the Gate','CHOP'],['Rear Guard','CHOP'],['Discus','CUT']],
kensai:[['Running Lotus','CUT'],['Dragon Coils','SWEEP'],['Iron Heel','CHOP'],['Drifting Leaf','CUT'],['Wind Circle','SWEEP']],
dragoon:[['Skyfall Lance','CHOP'],["Dragon's Breath",'CHOP'],['Haft Breaker','CHOP'],['Tail Lash','SWEEP'],['Wing Hook','CUT']],
valkyrie:[['Valhalla Dive','CHOP'],['Sunlance','CHOP'],['Wing Beat','CHOP'],['Feather Fall','CUT'],['Solar Orbit','cos(120)']],
asura:[['Thunder Overhand','CHOP'],['Twin Thunder Palm','CHOP'],['Mountain Kick','CHOP'],['Dragon Shove','CHOP'],['Spinning Fist','CUT']],
reaper:[['Raven Wheel','SWEEP'],['Death Sentence','SWEEP'],["Shepherd's Crook",'CHOP',', knockback: 4'],['Parting Harvest','SWEEP'],['Walking Shadow','SWEEP']],
berserker:[['Wolf Leap','CHOP'],['Unchained','SWEEP'],['War Boot','CHOP'],['Torn Cross','CUT'],['Rolling Axe','SWEEP']],
anubis:[['Sky Burial','CUT'],['Weighing of the Soul','CHOP'],['Open Palm','CHOP'],['Bow to the Dead','CUT'],['Circle of Ra','CUT']],
monk:[['Pole Vault Kick','CHOP'],['Temple Bell','SWEEP'],['Door Knock','CHOP'],['Falling Rain','CHOP'],['Wheel of Law','cos(120)']]};
const K=['dash_heavy','charged','heavy_forward','heavy_back','heavy_side'];
const only=process.argv.slice(2);
for(const c of only){const i=t.indexOf('\n  '+c+': {');const j=t.indexOf('      air_heavy:',i);const e=t.indexOf('\n',j)+1;if(t.slice(e,e+30).includes('dash_heavy'))continue;
t=t.slice(0,e)+N[c].map(([n,a,x],k)=>`      ${K[k]}: { name: ${n.includes("'")?`"${n}"`:`'${n}'`}${x||''}, ${a.startsWith('cos')?'arcCos: '+a:'...'+a} },\n`).join('')+t.slice(e)}
fs.writeFileSync(F,t);
