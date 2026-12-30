import { glassPanel, wallGlass } from '../services/WallGlass.ts';
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { buildStationModel } from '../entities/StationModels.ts';
import { buildFacilityModel } from '../entities/FacilityModels.ts';
import { loungeArtwork, drawFittedText } from '../services/LoungeArtwork.ts';
import { furnishLounge } from './HallLounge.ts';
import { StaticPalette } from '../services/StaticBatch.ts';
import { arenaCapacity, arenaTeams, type ArenaState } from '../data/TournamentArena.ts';
import { SERVICE_ROOM_ENTRY_WALL_HEIGHT } from '../data/world-layout.ts';
import { audienceShift, cameraZAt, cabinetX, stationCount, hallBounds, hallEntrances, hallWalls, hallPads, playerAt, seatAt, stageWallZ, vipSeat } from '../data/HallLayout.ts';

export function cup() {
  const group = new T.Group();
  const gold = new T.MeshStandardMaterial({ color: 0xffc64d, emissive: 0x663100, metalness: .4, roughness: .32 });
  const base = new T.Mesh(new RoundedBoxGeometry(.32,.084,.28,1,.023),
    new T.MeshStandardMaterial({color:0x2d3239,roughness:.48}));
  base.position.y=.043;
  group.add(base);
  const plaque = new T.Mesh(new T.BoxGeometry(.176,.039,.012),gold);
  plaque.position.set(0,.048,.145);
  group.add(plaque);
  const profile = [[0,.085],[.11,.085],[.108,.112],[.061,.139],[.037,.177],[.039,.21],
    [.082,.233],[.13,.269],[.163,.324],[.182,.401],[.196,.47],[.191,.49],[.177,.486],
    [.168,.435],[.151,.374],[.122,.318],[.085,.286],[.036,.269],[0,.265]];
  group.add(new T.Mesh(new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),16),gold));
  for (const side of [-1,1]) {
    const handle = new T.Mesh(new T.TorusGeometry(.085,.013,5,12),gold);
    handle.position.set(.179*side,.385,0);
    handle.scale.set(.68,1.2,1);
    group.add(handle);
  }
  return group;
}

export interface HallSlider {
  x:number; z:number; alongX:boolean; width:number; leaves:T.Group[]; open:boolean;
}

export function hallModels(root: T.Group, shell: T.Group, arena: ArenaState, score: T.Texture, feed: T.Texture) {
  const { maxX: w, minZ: b } = hallBounds(arena.level);
  const e = arena.equipment, pads = hallPads(arena.level);
  const teams = arenaTeams(arena.active ?? arena.last).map(t => new T.Color(t.color).getHex());
  const ink = 0x141928, steel = 0x414f66, gold = 0xffba55, white = 0xdde7ed, ice = 0x69efff;
  const inks = new Map<string,T.Material>();
  function paint(color: number, lit = false) {
    const key = String(color) + lit;
    if (!inks.has(key)) inks.set(key, lit ? new T.MeshBasicMaterial({color}) : new T.MeshStandardMaterial({color}));
    return inks.get(key)!;
  }
  function box(c: number, x: number, y: number, z: number, width: number, h: number, d: number, lit = false, parent = root) {
    const m = new T.Mesh(new T.BoxGeometry(width,h,d),paint(c,lit));
    m.position.set(x,y,z);
    parent.add(m);
    return m;
  }
  function bevel(c: number, x: number, y: number, z: number, width: number, h: number, d: number, radius = .025) {
    const mesh = new T.Mesh(new RoundedBoxGeometry(width,h,d,1,radius),paint(c));
    mesh.position.set(x,y,z);
    root.add(mesh);
    return mesh;
  }

  function cylinder(c: number, x: number, y: number, z: number, radius: number, height: number, lit = false) {
    const mesh = new T.Mesh(new T.CylinderGeometry(radius,radius,height,10),paint(c,lit));
    mesh.position.set(x,y,z);
    root.add(mesh);
    return mesh;
  }

  function fitModel(model: T.Group, x: number, y: number, z: number, width: number, height: number, depth: number, yaw = 0) {
    const bounds = new T.Box3().setFromObject(model);
    const size = bounds.getSize(new T.Vector3());
    const center = bounds.getCenter(new T.Vector3());
    model.scale.set(width/size.x,height/size.y,depth/size.z);
    model.position.set(x-center.x*model.scale.x,y-bounds.min.y*model.scale.y,z-center.z*model.scale.z);
    model.updateMatrixWorld(true);
    for (const child of [...model.children]) {
      if (!(child instanceof T.Mesh)) continue;
      child.geometry.applyMatrix4(child.matrixWorld);
      if (yaw) child.geometry.translate(-x,0,-z).rotateY(yaw).translate(x,0,z);
      child.position.set(0,0,0);
      child.rotation.set(0,0,0);
      child.scale.setScalar(1);
      child.castShadow = child.receiveShadow = false;
      root.add(child);
    }
  }

  const finishes = [0x727d86,0x3e505f,0x353b47,0x99adb9,0xc2a065];
  const trim = (level: number) => finishes[Math.max(1,level)-1];
  const housing = 0x222934;
  const charcoal = 0x242730;

  function ring(x: number,y: number,z: number,r: number,c: number) {
    const mesh = new T.Mesh(new T.TorusGeometry(r,.015,4,12), paint(c,true));
    mesh.position.set(x,y,z);
    root.add(mesh);
  }
  function screen(x: number,y: number,z: number,size: number,level: number,texture=score,ratio=.29) {
    const height=size*ratio;
    bevel(housing,x,y,z,size+.24,height+.24,.23,.045);
    box(trim(level),x,y-height/2-.07,z+.111,size+.15,.091,.034);
    for (const side of [-1,1]) {
      box(trim(level),x+side*(size/2+.068),y,z+.11,.07,height+.15,.041);
      box(charcoal,x+side*size*.36,y-.21,z-.15,.12,height+.63,.17);
    }
    if (level>=2) for (let tile=1; tile<level+2; tile++) {
      box(0x344053,x-size/2+tile*size/(level+2),y,z-.125,.035,height,.027);
    }
    if (level>=4) box(ice,x,y-height/2-.112,z+.13,size*.86,.015,.017,true);
    if (level===5) for (const side of [-1,1])
      box(gold,x+side*(size/2+.055),y,z+.135,.018,height*.88,.014,true);
    const face = new T.Mesh(new T.PlaneGeometry(size,height),new T.MeshBasicMaterial({map:texture,toneMapped:false}));
    face.position.set(x,y,z+.12);
    root.add(face);
    box(ice,x,y+height/2+.09,z+.12,size,.035,.025,true);
  }
  const dz=audienceShift(arena.level), vipRoomBack=stageWallZ(arena.level), spectatorScreenZ=vipRoomBack+.35;
  const depth = 10-b, middle = (10+b)/2;
  box(0x242437,w/2,-.15,middle,w,.3,depth);
  box(0x52516c,w/2,.004,middle,w-.45,.008,depth-.45);
  box(ink,10,.016,3.5-dz/2,1.85,.02,8+dz);
  box(ink,7,.022,9.2,2.6,.02,1.6);
  box(ink,w/2,.018,7.5,w,.024,2.8);
  for (const side of [-1,1]) {
    box(gold,10+side*.9,.03,2.92-dz/2,.034,.01,6.35+dz,true);
    box(gold,w/2,.038,7.5+side*1.38,w,.01,.034,true);
  }
  box(0x272b42,w/2,2.9,b,w,5.8,.22);
  box(0x272b42,0,2.9,middle,.22,5.8,depth);
  for (let x = 1; x < w; x += 2) box(steel,x,2.9,b+.14,.12,5.8,.14);
  for (const y of [.3,5.4]) {
    box(ice,w/2,y,b+.25,w,.04,.03,true);
    box(ice,.13,y,middle,.04,.04,depth,true);
  }
  // Cutaway walls become full height only in first person.
  const entrances=hallEntrances(arena.level);
  const [ , gateZ] = entrances.public;
  const east = [[w,(b+gateZ-1.5)/2,.18,gateZ-1.5-b],[w,(gateZ+1.5+10)/2,.18,10-gateZ-1.5]];
  for (const [x,z,l,d] of [[2.8,10,5.6,.18],[(8.4+w)/2,10,w-8.4,.18],...east]) {
    box(ink,x,.25,z,l,.5,d);
    box(0x222739,x,3.15,z,l,5.3,d,false,shell);
  }
  box(ink,w/2,5.9,middle,w,.18,depth,false,shell);
  for (let z=b+2;z<10;z+=3) box(white,w/2,5.79,z,w-.6,.05,.14,true,shell);
  for (const side of [-1,1]) {
    box(steel,7+side*1.4,1.4,10,.16,2.8,.2);
    box(gold,7+side*1.4,1.35,9.88,.05,2.7,.04,true);
    const entry=e[9], jamb=7.5+side*1.5;
    bevel(entry?trim(entry):steel,w,1.55,jamb,.28+entry*.034,3.1,.22+entry*.032);
    bevel(charcoal,w,.107,jamb,.43,.214,.42,.02);
    box(housing,w,1.63,jamb+side*.102,.242+entry*.033,2.81,.05);
    if(entry>=2) box(ice,w-.161,1.63,jamb,.025,2.59,.035,true);
    if(entry>=3) {
      bevel(housing,w+.43,2.44,jamb,.17,.22,.18);
      box(ice,w+.52,2.435,jamb,.026,.092,.11,true);
    }
    if(entry>=4) box(trim(entry),w+.205,1.58,jamb,.027,2.42,.066);
    if(entry>=5) box(gold,w-.244,1.66,jamb,.025,2.64,.035,true);
  }
  box(ink,7,2.8,10,3,.4,.22);
  function sign(text: string, width: number, x: number, y: number, z: number, yaw: number) {
    const plaque = loungeArtwork(width,.28,(ctx,aspect)=>{
      ctx.fillStyle='#f7efca';
      ctx.font='900 340px system-ui';
      ctx.textAlign='center';
      drawFittedText(ctx,aspect,text,256,375,470);
    });
    plaque.rotation.y=yaw;
    plaque.position.set(x,y,z);
    root.add(plaque);
  }
  sign('GAME ZONE',2.6,7,2.84,9.875,Math.PI);
  sign('GENERAL ADMISSION',3,w-.24,3.17,7.5,-Math.PI/2);
  sign('GENERAL ADMISSION',3,w+.24,3.17,7.5,Math.PI/2);
  const pane = new T.MeshStandardMaterial({color:0x96a9cf,transparent:true,opacity:.12,depthWrite:false});
  function glass(parent:T.Group,x:number,y:number,z:number,width:number,height:number,depth:number) {
    const mesh = new T.Mesh(new T.BoxGeometry(width,height,depth),pane);
    mesh.name = 'hallGlass';
    mesh.position.set(x,y,z);
    parent.add(mesh);
  }
  const doors: HallSlider[] = [];
  function slider([x,z]:[number,number], alongX:boolean, width:number, height:number, label?:string) {
    const offset = label ? .09 : .17;
    const leaves = [-1,1].map(side => {
      const leaf = new T.Group();
      leaf.name = 'hallSlider';
      leaf.rotation.y = alongX ? 0 : Math.PI/2;
      leaf.position.set(x+(alongX?side*width/4:offset),0,z+(alongX?offset:side*width/4));
      glass(leaf,0,(height+.075)/2,0,width/2-.045,height-.075,.035);
      box(0x272432,0,.075,0,width/2,.055,.06,false,leaf);
      box(0xd4c8b7,(alongX?-side:side)*(width/4-.09),1.05,0,.065,.27,.075,false,leaf);
      root.add(leaf);
      if (label) {
        const end=side*(width/2+.05);
        box(0xb47542,x+(alongX?end:0),1.24,z+(alongX?0:end),.11,2.48,.11);
        sign(label,width-.08,x+(alongX?0:side*.081),2.42,z+(alongX?side*.081:0),
          alongX?(side>0?0:Math.PI):side*Math.PI/2);
      }
      return leaf;
    });
    if (label) {
      box(0x272432,x,2.42,z,alongX?width:.15,.26,alongX?.15:width);
      box(0xe6a2ff,x,2.28,z,alongX?width:.17,.028,alongX?.17:width,true);
    }
    doors.push({x,z,alongX,width,leaves,open:false});
  }
  slider(entrances.public,false,2.62,2.91);
  slider(entrances.player,true,2.64,2.59);
  slider(entrances.vip,true,1.8,2.245,'VIP LOUNGE');
  slider(entrances.crew,true,1.8,2.245,'PLAYERS & ANCHORS');
  slider(entrances.common,false,2.7,2.245,'AUDIENCE');
  const glazing = wallGlass();
  for (const {x,z,width,depth,solid} of hallWalls(arena.level)) {
    const alongX=width>depth, top=SERVICE_ROOM_ENTRY_WALL_HEIGHT;
    const rail=(color:number,y:number,h:number,d:number,lit=false,inset=0) =>
      box(color,x,y,z,alongX?width-inset:d,h,alongX?d:depth-inset,lit);
    if (solid) {
      rail(0x272432,top/2,top,.14);
      rail(0x544852,top*.49,top*.29,.154,false,.024);
      rail(0xe6a2ff,top-.1,.024,.156,true,.024);
      continue;
    }
    rail(0x665b64,.235,.47,.12);
    rail(0xb47542,.478,.045,.145);
    root.add(glassPanel(glazing, alongX ? width : .035, top - .495, alongX ? .035 : depth, x, (top + .495) / 2, z));
    rail(0xb47542,top,.04,.07);
    rail(0xe6a2ff,.12,.019,.128,true);
  }
  box(ink,7,4.4,10,2.8,2.8,.18,false,shell);
  box(ink,w,4.65,7.5,.18,2.3,3,false,shell);
  box(ice,7,2.7,9.87,2.75,.045,.03,true);
  bevel(housing,w,3.17,7.5,.45,.34+.05*e[9],3.4);
  if(e[9]>=2) box(ice,w-.236,3.017-e[9]*.021,7.5,.021,.03,2.96,true);
  if(e[9]>=3) {
    bevel(trim(e[9]),w+.48,3.22,7.5,1.01,.12,3.23);
    for (const side of [-1,1]) box(0xffecd1,w+.49,3.15,7.5+side*.85,.71,.026,.067,true);
  }
  if(e[9]>=4) sign('TOURNAMENT HALL',2.8,w+1.01,3.27,7.5,Math.PI/2);
  box(0x353c4a,w+3,-.1,1.5,6,.2,17);
  if(e[9]>=5) for(const side of [-1,1]) {
    for(let i=0;i<5;i++) {
      box(gold,w-1.7+i*.95,.45,7.5+side*.95,.075,.9,.075);
      box(gold,w-1.7+i*.95,.04,7.5+side*.95,.22,.075,.22);
    }
    box(0x9e2141,w+.2,.72,7.5+side*.95,3.8,.055,.05);
    box(gold,w+.75,.066,7.5+side*.76,5,.008,.04,true);
  }
  if(e[9]>=5) box(0x941632,w+.75,.052,7.5,5,.02,1.64);
  for(let lane=0;lane<6;lane++) {
    const x=w+.79+lane*.92;
    for(let i=0;i<6;i++) box(steel,x,.38,-4.25+i*2.2,.065,.76,.065);
    box(e[9]>=4?gold:ice,x,.71,1.25,.05,.055,11);
  }
  const count = stationCount(arena);
  box(ink,9.15,.14,b+2.7,17.9,.28,4.4);
  screen(10,3.5,b+.55,7.8+e[3]*1.25,e[3]);
  const feedWidth=3.85+e[3]*.18, feedHeight=2.8+feedWidth*.28125;
  for(const x of [6.1,12.55]) {
    for(const side of [-1,1]) box(housing,x+side*feedWidth*.45,4.67,spectatorScreenZ,.061,2.36,.075);
    screen(x,feedHeight,spectatorScreenZ,feedWidth,e[3],feed,.5625);
  }
  const [vipX]=vipSeat(1,arena.level);
  if (e[13]) furnishLounge(root,arena.level,e[13],box,bevel,cylinder);
  screen(vipX,2.34,vipRoomBack+.35,2.82+e[13]*.18,Math.max(1,e[13]),feed,.5625);
  if(!e[13]) for(let i=0;i<3;i++) {
    const [x,z]=vipSeat(i,arena.level);
    bevel(housing,x,.27,z,.83,.49,.76);
    bevel(0x435368,x,.45,z,.72,.12,.67);
    bevel(0x435368,x,.71,z+.31,.81,.51,.16);
  }
  for(let i=0;i<e[3];i++) for(const side of [-1,1])
    box(teams[side===1?1:0],10+side*(7+.16*i),3,b+.52,.07,3.4,.2,true);
  for (let i=0;i<count;i++) {
    const [x,z]=playerAt(i,count,b), tint=teams[i<count/2?0:1];
    box(tint,x,.28,b+4.92,1.39,.08,.06,true);
    const [,desk,chair] = e;
    const pc = e[0], surface = 1.065;
    fitModel(buildStationModel('builtin:station-desk-'+Math.min(desk,4),'medium'),
      x,.28,z-.78,1.29+desk*.021,.785,.77);
    if (desk>=3) box(trim(desk),x,.986,z-.397,1.13,.027,.02);
    if (desk===5) {
      bevel(charcoal,x,.95,z-.82,1.18,.08,.47);
      box(gold,x,1.048,z-.387,1.36,.015,.015,true);
    }

    fitModel(buildStationModel('builtin:station-chair-'+Math.min(chair,4),'medium'),
      x,.28,z,.55,.85+chair*.04,.54);
    if (chair===5) {
      bevel(housing,x,1.212,z+.265,.41,.19,.075);
      for (const side of [-1,1]) box(gold,x+side*.17,1.21,z+.306,.014,.12,.008,true);
    }

    fitModel(buildStationModel('builtin:station-monitor-'+Math.min(pc,4),'medium'),
      x-.08,surface,z-.96,.52+pc*.057,.55,.23);
    fitModel(buildStationModel('builtin:station-pc-'+Math.min(pc,4),'medium'),
      x+.516,surface,z-.93,.205,.557,.34);
    fitModel(buildStationModel('builtin:station-keyboard-'+Math.min(pc,4),'medium'),
      x-.07,surface,z-.547,.39,.036,.145);
    fitModel(buildStationModel('builtin:station-mouse-'+Math.min(pc,4),'medium'),
      x+.242,surface,z-.547,.082,.048,.118);
    for (let row=0; row<4; row++) for (let column=0; column<12; column++) {
      box(column % 4 === 0 && pc>=3 ? trim(pc) : 0x414b57,
        x-.07+(column-5.5)*.029,surface+.037,z-.547+(row-1.5)*.028,.022,.006,.021);
    }
    if (pc>=2) fitModel(buildStationModel('builtin:station-headphones-'+Math.min(pc,4),'medium'),
      x-.527,surface,z-.91,.146,.256,.16);
    if (pc===5) {
      box(tint,x+.516,surface+.553,z-.757,.18,.013,.009,true);
      box(tint,x-.08,surface+.52,z-1.078,.45,.014,.01,true);
      for (let port=0; port<3; port++) box(charcoal,x+.48+port*.033,surface+.535,z-.754,.017,.009,.006);
    }
  }
  const upholstery = [0x576575,0x394c62,0x354452,0x442f47,0x252732];
  for(let i=0;i<arenaCapacity(arena);i++){
    const [x,z]=seatAt(i,arena.level), tint=teams[i%2], level=e[4];
    const backHeight=.34+.048*level, fabric=upholstery[level-1];
    cylinder(trim(level),x,.20,z,.064,.33);
    bevel(charcoal,x,.057,z,.54,.075,.45,.018);
    bevel(fabric,x,.422,z,.55,.109,.49,.024);
    bevel(trim(level),x,.675,z+.216,.54,backHeight,.081,.022).rotation.x=-.09;
    bevel(fabric,x,.681,z+.161,.48,backHeight*.89,.039,.017).rotation.x=-.09;
    box(tint,x,.855+level*.013,z+.255,.34,.021,.011);
    if(level>=2) box(white,x,.714,z+.259,.088,.035,.008);
    if(level>=3) for(const side of [-1,1]) {
      box(trim(level),x+side*.268,.515,z+.103,.024,.18,.031);
      bevel(charcoal,x+side*.268,.597,z,.049,.045,.326,.014);
    }
    if(level>=4) bevel(fabric,x,.806+level*.016,z+.147,.31,.059,.045,.015);
    if(level===5) box(gold,x,.44,z-.247,.39,.012,.007);
  }
  // Broadcast desk, microphones, side feed and camera tripods.
  const booth=b+4.4;
  screen(19.8,2.6,b+.6,4+.5*e[6],e[6]);
  const broadcast=e[6], camera=e[7];
  const boothWidth=3+.2*broadcast;
  bevel(charcoal,19.8,.07,booth,boothWidth,.12,.7);
  bevel(housing,19.8,.52,booth,boothWidth-.26,.94,.65,.055);
  bevel(trim(broadcast),19.8,1.04,booth,boothWidth+.20,.09,.84,.04);
  for (const side of [-1,1]) {
    bevel(trim(broadcast),19.8+side*(boothWidth/2-.20),.52,booth+.3,.15,.86,.16);
    bevel(0x141c24,19.8+side*.83,.6,booth+.346,.96,.45,.05);
    if(broadcast>=3) box(ice,19.8+side*.83,.395,booth+.376,.91,.025,.015,true);
    const x=19.8+side*.75, cameraZ=cameraZAt(arena.level);
    fitModel(buildStationModel('builtin:station-monitor-'+Math.min(broadcast,4),'medium'),
      x,1.085,booth,.53,.38,.22,Math.PI);
    cylinder(charcoal,x+.34,1.105,booth-.06,.069,.03);
    cylinder(trim(broadcast),x+.34,1.29,booth-.06,.019,.35).rotation.x=.15;
    const mic=cylinder(housing,x+.34,1.49,booth-.06,.046,.16);
    mic.rotation.x=1.23;
    if(broadcast>=2) {
      bevel(charcoal,x-.13,1.096,booth-.28,.32,.028,.19,.009);
      for(let channel=0; channel<broadcast; channel++)
        box(channel===0?ice:trim(broadcast),x-.245+channel*.047,1.116,booth-.28,.027,.012,.083,channel===0);
    }
    if(broadcast===5) box(gold,x,.76,booth+.376,.75,.023,.014,true);
    for(let leg=0;leg<3;leg++) {
      const angle=leg*Math.PI*2/3;
      const strut=box(trim(camera),x+Math.sin(angle)*.13,.61,cameraZ+Math.cos(angle)*.13,.045,1.2,.045);
      strut.quaternion.setFromAxisAngle(new T.Vector3(Math.cos(angle),0,-Math.sin(angle)),-.22);
      cylinder(charcoal,x+Math.sin(angle)*.26,.04,cameraZ+Math.cos(angle)*.26,.053,.067);
    }
    cylinder(housing,x,1.25,cameraZ,.095,.21);
    bevel(housing,x,1.5,cameraZ,.29,.255,.33+.025*camera);
    const lensZ=cameraZ-.23-camera*.019;
    cylinder(charcoal,x,1.5,lensZ,.087+camera*.007,.16).rotation.x=Math.PI/2;
    cylinder(0x345169,x,1.5,lensZ-.084,.059+camera*.004,.015).rotation.x=Math.PI/2;
    if(camera>=2) ring(x,1.5,lensZ-.09,.068,trim(camera));
    if(camera>=3) bevel(charcoal,x+.12,1.68,cameraZ,.15,.075,.19);
    if(camera>=4) bevel(0x344446,x+.23,1.57,cameraZ,.085,.13,.16,.016);
    if(camera===5) box(0xff5f4d,x,1.641,lensZ+.041,.068,.018,.016,true);
  }
  const lights=e[5];
  for(const offset of [-.1,.1]) box(trim(lights),10,4.96+offset,b+3,16,.065,.095);
  for(let i=0;i<24;i++) box(steel,2.35+i*.665,4.96,b+3,.034,.25,.045).rotation.z=i%2?.69:-.69;
  for(let i=0;i<4+lights*2;i++){
    const x=2.5+i*15/(3+lights*2), z=b+3, tint=i%2?ice:gold;
    box(trim(lights),x,4.811,z,.13,.19,.11);
    bevel(housing,x,4.67,z,.34,.19,.29,.037);
    cylinder(charcoal,x,4.543,z,.154,.094);
    cylinder(lights>=3?tint:0xffecd1,x,4.491,z,.106+lights*.005,.019,true);
    if(lights>=2) for(const side of [-1,1]) box(trim(lights),x+side*.158,4.615,z,.026,.158,.18);
    if(lights>=4) box(tint,x,4.67,z+.148,.112,.02,.007,true);
    if(lights===5) cylinder(tint,x,4.475,z,.052,.009,true);
  }
  if (!e[8] && (arena.active || arena.postMatchRemaining)) {
    box(ink,10,.06,-4.45-dz,4,.12,1.65);
    box(gold,10,.115,-3.61-dz,4,.025,.035,true);
  }
  if(e[8]){
    const level=e[8], width=4+.5*level;
    bevel(charcoal,10,.09,-4.45-dz,width,.18,1.62,.037);
    bevel(trim(level),10,.216,-4.45-dz,width-.05,.128,1.61,.025);
    box(level>=4?0x613041:0x2e343d,10,.282,-4.45-dz,width-.16,.012,1.46);
    box(level>=3?gold:trim(level),10,.24,-3.636-dz,width-.25,.029,.02,level>=3);
    for(let tier=0;tier<level;tier++) {
      bevel(tier%2 ? trim(level):housing,10,.31+tier*.05,-4.6-dz,.8-tier*.07,.05,.54,.013);
    }
    if(level>=2) for(const side of [-1,1])
      box(trim(level),10+side*(width/2-.17),.117,-3.61-dz,.16,.111,.027);
    if(level===5) box(ice,10,.19,-3.628-dz,width*.62,.012,.013,true);
  }
  for(const i of [10,11,12,14]){
    const level=e[i];
    if(!level) continue;
    const [x,z]=pads[i];
    if(i===11 || i===12) {
      fitModel(buildFacilityModel('builtin:facility-'+(i===11?'food':'vending')+'-'+level),
        cabinetX,0,z,1.46,1.78+level*.067,.86,Math.PI/2);
    } else if(i===10){
      for(const sx of [x,18]) {
        bevel(charcoal,sx,.11,z,.83,.22,.76);
        for(let j=0;j<level+1;j++){
          const y=.41+.43*j;
          bevel(housing,sx,y,z,.68,.415,.61,.036);
          box(trim(level),sx,y,z+.31,.605,.363,.024);
          cylinder(charcoal,sx,y-.024,z+.332,.135,.02).rotation.x=Math.PI/2;
          cylinder(0x465660,sx,y-.024,z+.344,.051,.008).rotation.x=Math.PI/2;
          box(charcoal,sx,y+.143,z+.331,.225,.037,.013);
          if(level>=3) ring(sx,y-.024,z+.35,.141,level===5?gold:0x526775);
          if(level>=4) box(ice,sx+.26,y-.145,z+.333,.025,.02,.009,true);
        }
      }
    } else {
      bevel(charcoal,x,.074,z,1.26,.145,.68);
      bevel(housing,x,.53,z,1.16,.87,.58,.048);
      bevel(trim(level),x,1.011,z,1.32,.09,.71,.025);
      bevel(charcoal,x-.23,1.17,z,.29,.235,.25);
      bevel(0x203851,x-.23,1.217,z+.138,.25,.148,.018,.012);
      box(ice,x-.23,1.21,z+.151,.142,.019,.01,true);
      if(level>=2) for(let key=0;key<level+1;key++) box(trim(level),x+.14+key*.042,1.07,z+.142,.033,.026,.044);
      if(level>=3) bevel(trim(level),x+.36,1.104,z-.16,.24,.106,.225);
      if(level>=4) box(ice,x,.888,z+.303,.83,.031,.017,true);
      if(level===5) box(gold,x,.19,z+.303,.64,.026,.022);
    }
  }
  new StaticPalette().batch(root);
  new StaticPalette().batch(shell);
  return doors;
}
