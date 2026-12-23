import { arenaCapacity, installedArenaPCs, UNLOCK_HALL, type ArenaState } from './TournamentArena.ts';

export const hallBounds = (level: number) => ({ minX: 0, maxX: 22 + 2 * level, minZ: -10 - 2 * level, maxZ: 10 });
export type Spot = [number, number];
export const vipWallX = 19;
export const vipRoomFront = 5;
export const audienceShift = (level:number) => (level-1)*1.4;
export const stageWallZ = (level:number) => -6.35-audienceShift(level);
export const cameraZAt = (level:number) => Math.min(hallBounds(level).minZ+6.4,stageWallZ(level)-.55);
export function seatAt(i: number, level: number): Spot {
  return [10 + (i % 2 ? 1 : -1) * (1.45 + Math.floor(i % 20 / 2) * .70), Math.floor(i / 20) * 1.5 - audienceShift(level)];
}
export function playerAt(i: number, count: number, back: number): Spot {
  return [9.15 + (i < count / 2 ? -1 : 1) * (.99 + (i % (count / 2)) * 1.43), back + 3.4];
}
export function hallEntrances(level: number) {
  const {maxX} = hallBounds(level);
  return {
    public: [maxX,7.5] as Spot, common: [vipWallX,7.5] as Spot,
    vip: [(vipWallX+maxX)/2,vipRoomFront] as Spot,
    crew: [16.45,stageWallZ(level)] as Spot, player: [7,10] as Spot
  };
}

export function vipSeat(i: number, level: number): Spot {
  return [(hallBounds(level).maxX+vipWallX)/2+(i-1)*1.12,-audienceShift(level)/2];
}

export function hallWalls(level: number) {
  const {maxX}=hallBounds(level);
  const {crew:[crew,back],vip:[vip],common:[,common]}=hallEntrances(level);
  const horizontal = (left:number,right:number,z:number,solid:boolean) =>
    ({x:(left+right)/2,z,width:right-left,depth:.14,solid});
  const vertical = (from:number,to:number) =>
    ({x:vipWallX,z:(from+to)/2,width:.14,depth:to-from,solid:true});
  return [
    horizontal(0,crew-1,back,false),
    horizontal(crew+1,vipWallX,back,false),
    horizontal(vipWallX,maxX,back,true),
    vertical(back+.07,common-1.45), vertical(common+1.45,10),
    horizontal(vipWallX+.07,vip-1,vipRoomFront,true),
    horizontal(vip+1,maxX,vipRoomFront,true)
  ];
}

// The wall face is at .11 and the cabinet is .86 deep.
export const cabinetX = .11 + .86/2;
export function hallPads(level: number): Record<number, Spot> {
  const { maxX } = hallBounds(level);
  const dz=audienceShift(level);
  return { 8: [10,-4-dz], 9: [maxX-2,7.5], 10: [2,-5.73-dz], 11: [.94,-2-dz], 12: [.94,-3.5-dz],
    13: [(maxX+vipWallX)/2,3.2], 14: [maxX-2,9.13] };
}
export function competitorCount(arena: ArenaState) {
  const show = (arena.active ?? (arena.postMatchRemaining ? arena.last : null))?.show;
  return show ? [4,4,6,8,10][show.rank] : 4;
}

// Supply temporary stations only when a booked league needs more than the installed pairs.
export function stationCount(arena: ArenaState) {
  return Math.max(installedArenaPCs(arena.equipment[0]),competitorCount(arena));
}

// Shared furniture footprints keep the central entrance and the right-hand VIP aisle open.
export function loungeFurniture(level:number,tier:number) {
  const {maxX}=hallBounds(level);
  const [cx,cz]=vipSeat(1,level);
  const back=stageWallZ(level);
  if (level<UNLOCK_HALL[13]) return [];
  const pieces: {kind:'console'|'tea'|'suite'|'palm'|'bench'; x:number; z:number; width:number; depth:number}[]=[
    {kind:'console',x:cx,z:back+.6,width:4.3+tier*.36,depth:.85},
    {kind:'tea',x:cx,z:cz-2.16,width:2.6+tier*.16,depth:.92},
  ];
  for (const side of [-1,1]) {
    pieces.push({kind:'suite',x:cx+side*3.56,z:2.09,width:2.36,depth:2.78});
    pieces.push({kind:'palm',x:cx+side*3.75,z:back+1.5,width:.75,depth:.75});
    if(tier>=2) pieces.push({kind:'bench',x:cx+side*2.35,z:back+3.12,width:2.3,depth:1});
  }
  if(tier>=3) pieces.push({kind:'palm',x:maxX-.8,z:cz-2.74,width:.75,depth:.75});
  if(tier>=4) pieces.push({kind:'palm',x:vipWallX+.76,z:-.36,width:.75,depth:.75});
  return pieces;
}

export function hallObstacles(arena: ArenaState) {
  const { minZ } = hallBounds(arena.level);
  const blocks: number[][] = [];
  const block = (x: number, z: number, w: number, d: number) =>
    blocks.push([x - w / 2, x + w / 2, z - d / 2, z + d / 2]);
  const count = stationCount(arena);
  for (let i = 0; i < count; i++) {
    const [x,z] = playerAt(i,count,minZ);
    block(x,z-.42,1.4,1.6);
  }
  for (let i=0; i<arenaCapacity(arena); i++) block(...seatAt(i,arena.level),.62,.56);
  for (const x of [19.05,20.55]) block(x,cameraZAt(arena.level),.44,.44);
  if (arena.equipment[8]) block(10,-4.6-audienceShift(arena.level),.8,.54);
  block(19.8, minZ + 4, 4, 2.2);
  block(10, minZ + .55, 8.04 + arena.equipment[3]*1.25, .23);
  const pads = hallPads(arena.level);
  for (const i of [11,12]) if (arena.equipment[i]) block(cabinetX,pads[i][1],.86,1.46);
  for (const i of [10,14]) if (arena.equipment[i]) block(...pads[i], 1.35, 1.3);
  for (const wall of hallWalls(arena.level)) block(wall.x,wall.z,wall.width,wall.depth);
  for (let i=0;i<3;i++) block(...vipSeat(i,arena.level),.95,1.02);
  const lounge=arena.equipment[13];
  if (lounge) {
    for (const p of loungeFurniture(arena.level,lounge)) block(p.x,p.z,p.width,p.depth);
    const right=hallBounds(arena.level).maxX;
    const mid=(stageWallZ(arena.level)+vipRoomFront)/2;
    block(vipWallX+1.16,mid-2.55,1.96,2.4+lounge*.43);
    for(const x of [vipWallX+.73,right-.73]) block(x,vipRoomFront-.81,.49,.49);
    if(lounge>=3) block(right-.78,vipSeat(1,arena.level)[1],1,3.26);
    if(lounge===5) block(right-2.18,vipSeat(1,arena.level)[1],1.16,1.16);
  }
  if (arena.equipment[10]) block(18,pads[10][1],1.2,1);

  return blocks;
}
export function standingSpot(i: number, level: number): Spot {
  // Five staggered rows facing the podium. Leave the central aisle clear.
  return [10 + (i % 2 ? 1 : -1) * (.85 + (Math.floor(i / 2) % 8) * .74), -3.18 - audienceShift(level) + .62 * Math.floor(i / 16)];
}
export function queueSpot(i: number, right: number): Spot {
  const row = Math.floor(i / 16);
  return [right + 1.25 + row * .92, 7.5 - i % 16 * .83];
}
