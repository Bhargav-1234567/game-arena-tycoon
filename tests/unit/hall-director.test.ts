import test from 'node:test';
import assert from 'node:assert/strict';
import { directHall, type Pose } from '../../src/data/HallDirector.ts';
import { competitorCount, stationCount, hallBounds, hallEntrances, hallWalls, hallObstacles, hallPads, seatAt, queueSpot, vipSeat } from '../../src/data/HallLayout.ts';
import { arenaCapacity, arenaScore, scheduleShow, showPhase, validateArena, vipCount, type ArenaState } from '../../src/data/TournamentArena.ts';
import { NeighborhoodSystem } from '../../src/systems/NeighborhoodSystem.ts';

function fixture(level = 5): ArenaState {
  const arena: ArenaState = { level, equipment:Array(15).fill(5), active:null, last:null };
  arena.active = { rounds:[0,1,1], ticketRevenue:100, sponsorRevenue:100, prize:500, attendance:arenaCapacity(arena), remaining:0 };
  scheduleShow(arena,arena.active,4,1000);
  return arena;
}

test('installed PC pairs remain on stage regardless of the booked team size',()=>{
  const arena=fixture();
  arena.active!.show!.rank=0;
  for (let tier=1;tier<=5;tier++) {
    arena.equipment[0]=tier;
    assert.equal(stationCount(arena),2+2*tier);
    assert.equal(competitorCount(arena),4);
  }
  arena.active!.show!.rank=4;
  assert.equal(competitorCount(arena),10);
  assert.equal(stationCount(arena),12);
  arena.equipment[0]=1;
  assert.equal(stationCount(arena),10);
});

test('VIP boundaries, automatic sales and save integrity',()=>{
  assert.deepEqual([vipCount(0,.099),vipCount(0,.1),vipCount(1,.299),vipCount(1,.3)], [1,0,1,0]);
  assert.deepEqual([2,3,4].map(r=>vipCount(r,.999)),[1,2,3]);
  const arena = fixture();
  const match = arena.active!;
  assert.equal(match.show!.sales,20*(28+20));
  assert.equal(match.sponsorRevenue,100+match.show!.tips+match.show!.sales);
  validateArena(structuredClone(arena));
  match.show!.vips=4;
  assert.throws(()=>validateArena(arena));
});

test('full house enters on the right, cheers, awards one cup, exits and cleans up',()=>{
  const arena = fixture(), match=arena.active!;
  function frame(t:number) {
    if(t<375) match.remaining=375-t;
    else { match.remaining=0; arena.last=match; arena.active=null; arena.postMatchRemaining=480-t; }
    const actors=new Map<number,Pose>();
    directHall(arena,(id,p)=>actors.set(id,p));
    return actors;
  }
  const waiting=frame(39);
  for(let i=0;i<80;i++) assert.ok(waiting.get(i+10)!.x>32);
  assert.equal(frame(98).get(-5)?.act,'shoot');
  assert.equal(frame(115).get(92)?.act,'sit');
  const game=frame(181);
  assert.equal(game.get(0)?.act,'play');
  assert.equal(frame(154).get(-10)?.act,'walk');
  assert.equal(frame(162).get(-10)?.act,'watch');
  assert.equal(frame(165).get(-10)?.act,'radio');
  assert.equal(game.get(-10)?.act,'signal');
  assert.equal(game.get(89)?.act,'sit');
  assert.equal(frame(198).get(10)?.act,'buy');
  frame(240);
  assert.deepEqual(arenaScore(match),[1,0]);
  frame(315);
  assert.deepEqual(arenaScore(match),[1,1]);
  const ceremony=frame(404);
  assert.equal([...ceremony.values()].filter(p=>p.act==='lift').length,1);
  assert.equal(ceremony.get(5)?.act,'lift');
  assert.equal(ceremony.get(0)?.act,'clap');
  for(let i=10;i<90;i++) assert.ok(['wave','clap'].includes(ceremony.get(i)!.act));
  assert.equal(frame(430).get(10)?.act,'walk');
  assert.equal(frame(460).get(-8)?.act,'sweep');
  assert.equal(frame(480).size,2);
  assert.equal(showPhase(arena),'Ready');
});

test('entrance stays fixed through five expansions with a clear aisle to the back',()=>{
  for(let level=1;level<=5;level++) {
    const arena=fixture(level), {minX,maxX,minZ,maxZ}=hallBounds(level);
    assert.deepEqual([minX,maxZ],[0,10]);
    const seats = Array.from({length:arenaCapacity(arena)},(_,i)=>seatAt(i,level).join('/'));
    assert.equal(new Set(seats).size,seats.length);
    for (let i=0;i<seats.length;i++) assert.ok(queueSpot(i,maxX)[0]>maxX);
    const blocks=hallObstacles(arena);
    const doors=hallEntrances(level);
    const path=[doors.public,doors.common,[18.38,7.5],[18.38,doors.crew[1]+1.6],
      [doors.crew[0],doors.crew[1]+1.6],doors.crew,[16.8,minZ+4.54],[9.15,minZ+4.54],[9.15,minZ+1]];
    for(let i=1;i<path.length;i++) for(let step=0;step<=150;step++) {
      const [x,z]=path[i].map((value,k)=>value+(path[i-1][k]-value)*step/150);
      assert.ok(!blocks.some(([l,r,t,b])=>x>l-.23 && x<r+.23 && z>t-.23 && z<b+.23),level+' at '+x+','+z);
    }
  }
});

test('VIP furnishings leave a walkable path to all three sofas at every purchasable tier',()=>{
  for (const expansion of [4,5]) for(let tier=1;tier<=5;tier++) {
    const arena=fixture(expansion);
    arena.equipment[13]=tier;
    const doors=hallEntrances(expansion);
    const walls=hallWalls(expansion);
    assert.equal(doors.public[1],doors.common[1]);
    assert.ok(walls.some(w=>w.solid && w.z===doors.crew[1] && w.x>doors.common[0]));
    const blocks=hallObstacles(arena);
    const visited=new Set<number>();
    for(let tick=900;tick<=1150;tick++) {
      arena.active!.remaining=375-tick/10;
      directHall(arena,(id,p)=>{
        if(id<90 || p.act!=='walk' || p.z>7.6 || p.x>doors.public[0]) return;
        if(Math.hypot(p.x-doors.vip[0],p.z-doors.vip[1])<.2) visited.add(id);
        const [sx,sz]=vipSeat(id-90,expansion);
        if(Math.abs(p.x-sx)<.05 && Math.abs(p.z-sz)<.76) return;
        assert.ok(!blocks.some(([l,r,t,b])=>p.x>l-.21 && p.x<r+.21 && p.z>t-.21 && p.z<b+.21),
          'VIP '+id+' obstructed at '+p.x+','+p.z);
      });
    }
    assert.equal(visited.size,3);
  }
});

test('old eight-item saves keep purchases, pads require payment, failed installation rolls back',()=>{
  const system=new NeighborhoodSystem();
  const state=system.state;
  state.arena={level:1,equipment:Array(8).fill(4),active:null,last:null};
  const restored=new NeighborhoodSystem(state);
  assert.deepEqual(restored.arena!.equipment,[...Array(8).fill(4),...Array(7).fill(0)]);
  assert.throws(()=>restored.upgradeArena(8),/pad/);
  assert.throws(()=>restored.upgradeArena(11,true),/Expand/);
  restored.persist=()=>false;
  assert.throws(()=>restored.upgradeArena(8,true));
  assert.equal(restored.arena!.equipment[8],0);
  restored.persist=(_,cash)=>cash===0;
  restored.upgradeArena(8,true);
  assert.equal(restored.arena!.equipment[8],1);
});


test('one exterior gate serves everyone, VIPs and crew use internal sliders', () => {
  for (let level=1;level<=5;level++) {
    const arena=fixture(level);
    const entrances=hallEntrances(level);
    const crossed=new Set<number>(), internal=new Set<number>(), exited=new Set<number>();
    const walls=hallWalls(level);
    const match=arena.active!;
    for(let tick=0;tick<=4600;tick++) {
      const time=tick/10;
      if(time>183 && time<375) continue;
      if(time>=375) {
        arena.active=null;
        arena.last=match;
        arena.postMatchRemaining=480-time;
      } else match.remaining=375-time;
      directHall(arena,(id,p)=>{
        if(id===-3||id===-4) {
          assert.ok(p.x>entrances.public[0]);
          return;
        }
        if(p.act!=='walk') return;
        if(Math.abs(p.x-entrances.public[0])<.18) {
          assert.ok(Math.abs(p.z-7.5)<1);
          (time<150?crossed:exited).add(id);
        }
        for(const wall of walls) {
          if(Math.abs(p.x-wall.x)<wall.width/2+.12 && Math.abs(p.z-wall.z)<wall.depth/2+.12)
            assert.fail('Wall crossing by '+id+' at '+time+' on level '+level);
        }
        if(time<183 && (id<10 || id>=90)) {
          const [x,z]=id>=90?entrances.vip:entrances.crew;
          if(Math.hypot(p.x-x,p.z-z)<.26) internal.add(id);
        }
      });
    }
    assert.equal(crossed.size,match.attendance+16);
    assert.deepEqual(exited,crossed);
    assert.equal(internal.size,16);
    arena.active=match;
    arena.postMatchRemaining=0;
    arena.active!.remaining=245;
    directHall(arena,(id,pose)=>{
      if(id<90) return;
      assert.equal(pose.act,'sit');
      assert.deepEqual([pose.x,pose.z],vipSeat(id-90,level));
    });
    const pads=hallPads(level);
    assert.equal(pads[11][0],pads[12][0]);
    assert.ok(Math.abs(pads[12][1]-pads[11][1])>1.46);
  }
});
