import { arenaScore, showTime, type ArenaState } from './TournamentArena.ts';
import { audienceShift, competitorCount, hallBounds, hallEntrances, hallPads, playerAt, queueSpot, seatAt, standingSpot, vipSeat, type Spot } from './HallLayout.ts';

export type Act = 'walk' | 'idle' | 'play' | 'sit' | 'wave' | 'clap' | 'lift' | 'speak' | 'shoot' | 'sweep' | 'buy' | 'watch' | 'radio' | 'signal';
export interface Pose { x: number; z: number; yaw: number; act: Act }
const at = ([x,z]: Spot, act: Act = 'idle', yaw = Math.PI): Pose => ({ x,z,act,yaw });
function walk(points: Spot[], fraction: number): Pose {
  const lengths = points.slice(1).map(([x,z],i) => Math.hypot(x-points[i][0],z-points[i][1]));
  let distance = Math.max(0, fraction) * lengths.reduce((a,b) => a+b,0);
  for (let i=0; i<lengths.length; i++) {
    const [x,z] = points[i], dx = points[i+1][0]-x, dz = points[i+1][1]-z;
    const len = lengths[i];
    if (len && distance <= len) return { x:x+dx*distance/len, z:z+dz*distance/len, yaw:Math.atan2(dx,dz), act:'walk' };
    distance -= len;
  }
  return at(points[points.length-1]);
}

// Stateless cues let a player arrive, leave or reload at any point in the show.
export function directHall(arena: ArenaState, pose: (id: number, p: Pose) => void) {
  const { maxX:w, minZ:b } = hallBounds(arena.level);
  const e = arena.equipment;
  const gates = hallEntrances(arena.level);
  const gate = gates.public, aisle: Spot = [10,7.5];
  const outside = ([x,z]: Spot): Spot => [x+5.6,z];
  const aisleX = 18.38;
  const fork: Spot = [aisleX,7.5];
  const dz = audienceShift(arena.level);
  const approach: Spot = [gates.crew[0],-4.78-dz];
  const crewPath: Spot[] = [gates.common,fork,[aisleX,approach[1]],approach,gates.crew,[16.8,b+4.54]];
  const vipPath: Spot[] = [[gates.vip[0],7.5],gates.vip,[gates.vip[0],2],
    [gates.vip[0]+2.08,2],[gates.vip[0]+2.08,-dz/2-1]];
  if (e[9] >= 5) for (const side of [-1,1]) pose(side === 1 ? -3 : -4, at([w+.52,7.5+side*1.27],'idle',Math.PI/2));
  const match = arena.active ?? (arena.postMatchRemaining ? arena.last : null);
  if (!match) return;
  const t = showTime(arena), n = competitorCount(arena), vip = match.show?.vips ?? 0;
  if (t >= 460) {
    for (let i=0;i<2;i++) pose(-8-i,at([5+i*10+Math.sin(t)*.4,6-(t-460)*.5-dz],'sweep'));
    return;
  }
  function depart(id: number, start: Spot, via: Spot[], delay: number) {
    const u = (t-425-delay)/19;
    if (u < 1) pose(id,u < 0 ? at(start) : walk([start,...via,gate,outside(gate)],u));
  }
  for (let i=0;i<2;i++) {
    const spot: Spot = [19.05+i*1.5,b+3.6];
    const via: Spot[] = [...crewPath,[9.15,b+4.54],[9.15,b+1.55],[22.55,b+1.55],[22.55,b+3.6]];
    if (t>=425) depart(-1-i,spot,via.reverse(),i);
    else if (t>=40+i*2) pose(-1-i,t<60 ? walk([outside(gate),gate,...via,spot],(t-40-i*2)/(20-i*2))
      : at(spot,t>=375 ? 'clap' : Math.floor((t>=180?t-180:t)/8)%2===i ? 'speak' : 'idle',0));
  }
  if (vip && t>=86 && t<121) for (let i=0;i<(vip>1?3:2);i++) {
    pose(-5-i,at([w+1.4+i,9.26],t>=90 && t<113?'shoot':'idle',Math.PI));
  }
  for (let i=0;i<vip;i++) {
    const seat = vipSeat(i,arena.level), front: Spot = [16.5,-3-dz+i*.8];
    const lounge: Spot = [seat[0],seat[1]-1];
    const arrival = 90+i*5;
    if (t < arrival) continue;
    if (t >=425) depart(90+i,front,[[aisleX,-.8-dz],fork,gates.common],i);
    else if (t>=375) pose(90+i,t<392 ? walk([seat,lounge,...vipPath.slice().reverse(),gates.common,fork,[aisleX,-.8-dz],front],(t-375)/17)
      : at(front,'clap',-Math.PI/2));
    else pose(90+i,t<arrival+15
      ? walk([outside(gate),gate,...vipPath,lounge,seat],(t-arrival)/15)
      : at(seat,'sit'));
  }
  // A floor official follows the players in, patrols behind the chairs and leaves with the crew.
  if (t>=131) {
    const right: Spot = [15.6,b+4.33], left: Spot = [4.4,b+4.33];
    if (t>=425) depart(-10,right,crewPath.slice().reverse(),0);
    else if (t<151) pose(-10,walk([outside(gate),gate,...crewPath,right],(t-131)/20));
    else if (t>=375) pose(-10,at(right,'clap',0));
    else {
      const phase=(t-151)%32;
      const from=phase<16?right:left, to=phase<16?left:right;
      const u=phase%16;
      pose(-10,u<10 ? walk([from,to],u/10) :
        at(to,u<13?'watch':phase<16?'radio':'signal',Math.PI+(phase<16?-.44:.44)));
    }
  }
  const score = arenaScore(match);
  for(let i=0;i<n;i++) {
    const seat = playerAt(i,n,b), start = 120+i;
    if(t<start) continue;
    const winner = (i<n/2)===(score[0]>score[1]);
    const member = i%(n/2);
    const podium: Spot = [10 + (member%2 ? 1 : -1)*Math.ceil(member/2)*.8,(winner?-4.06:-5.52)-dz];
    const access: Spot[] = [[seat[0],b+4.54]];
    if(t>=425) depart(i,podium,[approach,[aisleX,approach[1]],fork,gates.common],i*.8);
    else if(t>=375) pose(i,t<395 ? walk([seat,...access.reverse(),crewPath[crewPath.length-1],gates.crew,approach,podium],(t-375)/20) :
      at(podium,winner && !member ? 'lift' : 'clap',0));
    else if (t<start+20) pose(i,walk([outside(gate),gate,...crewPath,...access,seat],(t-start)/20));
    else pose(i,at(seat,t<150 || (t>=240 && t<245) ? 'wave' : t>=245 && t<254 ? 'clap' : 'play'));
  }
  for(let i=0;i<match.attendance;i++) {
    const id = 10+i, seat = seatAt(i,arena.level), front = standingSpot(i,arena.level);
    const queue = queueSpot(i,w), row: Spot = [seat[0],seat[1]-.61];
    const start = 40+i*(25-e[14]*1.5)/match.attendance;
    if(t<start) {
      const join = i*.32;
      if(t>=join) pose(id,t<join+12 ? walk([[queue[0],-6.7],queue],(t-join)/12) : at(queue,'idle',0));
      continue;
    }
    if(t<start+24) {
      pose(id,walk([queue,[queue[0],7.5],gate,gates.common,aisle,[10,row[1]],row,seat],(t-start)/24));
      continue;
    }
    if(t>=425) { depart(id,front,[[i%2?aisleX:10,front[1]],[i%2?aisleX:10,7.5],gates.common],i*.18); continue; }
    if(t>=375) {
      const f = (t-375-i*.075)/13;
      pose(id,f<0 ? at(seat,'sit') : f<1 ? walk([seat,row,[10,row[1]],[10,front[1]],front],f) : at(front,i%3?'clap':'wave'));
      continue;
    }
    const elapsed = t-182-Math.floor(i/4)*7;
    if(i%4===0 && elapsed>=0 && elapsed<42 && match.show?.buyers) {
      const startPath: Spot[] = [seat,row,[1.45,row[1]]];
      const pads = hallPads(arena.level);
      const snack: Spot = [1.45,pads[11][1]];
      const drink: Spot = [1.45,pads[12][1]];
      const first = e[11] ? snack : drink, last = e[12] ? drink : snack;
      pose(id,elapsed<15 ? walk([...startPath,first],elapsed/15) :
        elapsed<18 ? at(first,'buy',-Math.PI/2) : elapsed<24 ? walk([first,last],(elapsed-18)/6) :
        elapsed<27 ? at(last,'buy',-Math.PI/2) : walk([last,...startPath.reverse()],(elapsed-27)/15));
      continue;
    }
    const cheer = (t>=240 && t<249) || (t>=315 && t<322) || (t>180 && (t+i*7)%42<2);
    pose(id,at(seat,cheer ? i%2?'wave':'clap' : 'sit'));
  }
}
