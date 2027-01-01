import * as T from 'three';
import { hallBounds, loungeFurniture, stageWallZ, vipRoomFront, vipSeat, vipWallX } from '../data/HallLayout.ts';

const palettes = [
  [0x243955,0x365473,0x486986,0xbb8454,0xffd397],
  [0x174342,0x32615a,0x277166,0xd0a25e,0x9fffea],
  [0x502438,0x76394d,0x903a52,0xeaad86,0xffc392],
  [0x352449,0x563865,0x65447e,0xc4b7db,0xcfafff],
  [0x161e32,0x554232,0x263754,0xe1ad52,0xffe7ae]
];

// One repeating textile per room. Fine patterning doesn't need individual meshes.
function weave(level:number, base:number, thread:number) {
  const size=128, data=new Uint8Array(size*size*4);
  for(let j=0;j<size;j++) for(let i=0;i<size;i++) {
    const x=Math.abs((i+.5)/size-.5), y=Math.abs((j+.5)/size-.5);
    const r=Math.hypot(x,y), edge=Math.max(x,y);
    const ink = level===1 ? Math.abs(x+y-.5)<.018 :
      level===2 ? Math.abs(y-.15-.45*x)<.018 || Math.abs(y-.35+.45*x)<.018 :
      level===3 ? Math.abs(r-.35)<.015 || Math.abs(Math.hypot(.5-x,.5-y)-.35)<.015 :
      level===4 ? Math.abs(edge-.37)<.012 || Math.abs(x+y-.49)<.014 :
      Math.abs(Math.min(edge,(x+y)*.707)-.24)<.018 || r<.046 || x+y>.92;
    const c=ink?thread:base;
    data.set([c>>16,(c>>8)&255,c&255,255],(j*size+i)*4);
  }
  const map=new T.DataTexture(data,size,size);
  map.colorSpace=T.SRGBColorSpace;
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.generateMipmaps=true;
  map.minFilter=T.LinearMipMapLinearFilter;
  map.magFilter=T.LinearFilter;
  map.needsUpdate=true;
  return map;
}

type Block = (color:number,x:number,y:number,z:number,w:number,h:number,d:number,lit?:boolean)=>T.Mesh;
type Rounded = (color:number,x:number,y:number,z:number,w:number,h:number,d:number,radius?:number)=>T.Mesh;
type Round = (color:number,x:number,y:number,z:number,r:number,h:number,lit?:boolean)=>T.Mesh;

export function furnishLounge(root:T.Group, expansion:number, level:number, box:Block, bevel:Rounded, cylinder:Round) {
  const [floor,thread,fabric,trim,light]=palettes[level-1];
  const dark=0x181c26, ivory=0xf3e4cf;
  const back=stageWallZ(expansion), right=hallBounds(expansion).maxX;
  const [cx,cz]=vipSeat(1,expansion);
  const w=right-vipWallX-.2, d=vipRoomFront-back-.2, mid=(vipRoomFront+back)/2;
  const map=weave(level,floor,thread);
  map.repeat.set(Math.round(w/1.2),Math.round(d/1.2));
  const carpet=new T.Mesh(new T.PlaneGeometry(w,d),new T.MeshStandardMaterial({map,roughness:1}));
  carpet.name='VIP carpet '+level;
  carpet.rotation.x=-Math.PI/2;
  carpet.position.set(cx,.029,mid);
  root.add(carpet);
  for(const side of [-1,1]) for(const inset of level>=3?[.16,.25]:[.16]) {
    box(trim,cx,.033,mid+side*(d/2-inset),w-inset*2,.005,.025);
    box(trim,cx+side*(w/2-inset),.033,mid,.025,.005,d-inset*2);
  }

  // The seating centres are also the animation anchors for the three guests.
  for(let i=0;i<3;i++) {
    const [x,z]=vipSeat(i,expansion);
    const rise=.42+.075*level;
    bevel(dark,x,.17,z,1.06,.26,.89);
    bevel(trim,x,.29,z,1.04,.04,.88);
    bevel(fabric,x,.395,z,.82,.19,.7,.065);
    bevel(fabric,x,.47+rise/2,z+.32,.88,rise,.21,.06).rotation.x=.1;
    for(const side of [-1,1]) {
      bevel(level===1?trim:fabric,x+side*.46,.47,z,.14,.32,.76,.045);
      if(level>=2) cylinder(dark,x+side*.46,.634,z-.2,.048,.01);
      if(level>=3) bevel(trim,x+side*.39,.75,z+.18,.08,.43,.13);
    }
    if(level>=3) bevel(fabric,x,.46+rise,z+.26,.68,.19,.25,.07);
    if(level>=4) for(let n=-2;n<=2;n++) bevel(trim,x+n*.126,.79,z+.21,.025,.028,.029);
    if(level===5) {
      bevel(fabric,x,.24,z-.475,.81,.23,.19,.05).rotation.x=.32;
      box(light,x,.115,z+.45,.93,.017,.02,true);
    }
  }
  // Bar and espresso machine on the left, clear of the entrance and VIP route.
  const bx=vipWallX+.68, bz=mid-2.55, length=2.25+level*.43;
  bevel(dark,bx,.54,bz,.9,1,length);
  bevel(level>=4?ivory:trim,bx,1.06,bz,1.08,.1,length+.12);
  for(let i=0;i<level*3+5;i++) box(trim,bx+.46,.58,bz-length/2+(i+.5)*length/(level*3+5),.04,.72,.055);
  box(light,bx+.48,.97,bz,.018,.025,length,true);
  if(level>=3) bevel(trim,bx+.55,.44,bz-length/2+.36,.34,.76,.72);
  const coffee=bz+.53;
  bevel(level>=4?ivory:dark,bx,1.45,coffee,.42,.68,.52+level*.065,.045);
  bevel(trim,bx+.22,1.69,coffee,.32,.17,.55+level*.064);
  box(light,bx+.39,1.69,coffee,.012,.06,.19,true);
  box(dark,bx+.32,1.14,coffee,.36,.04,.58);
  for(const side of level>=3?[-1,1]:[0]) {
    cylinder(trim,bx+.32,1.55,coffee+side*.14,.035,.115);
    cylinder(ivory,bx+.32,1.23,coffee+side*.14,.087,.14);
    cylinder(0x493023,bx+.32,1.302,coffee+side*.14,.07,.006);
    if(level>=4) cylinder(0x513634,bx,1.87,coffee+side*.14,.112,.18);
  }
  for(let shelf=0;shelf<(level>=4?2:1);shelf++) {
    const y=1.13+shelf*.48;
    if(shelf) box(trim,bx-.16,y,bz-.56,.42,.045,.95);
    for(let i=0;i<level+1;i++) {
      const z=bz-.9+i*.14, col=[0x408e79,0xc98845,0x7e405d][i%3];
      cylinder(col,bx-.15,y+.15,z,.058,.25);
      cylinder(col,bx-.15,y+.31,z,.026,.1);
      cylinder(ivory,bx-.15,y+.14,z,.06,.08);
    }
  }
  for(let i=0;i<Math.min(level,3);i++) {
    const z=bz+(i-(Math.min(level,3)-1)/2)*.93;
    cylinder(dark,bx+1.12,.08,z,.26,.085);
    cylinder(trim,bx+1.12,.4,z,.055,.63);
    cylinder(fabric,bx+1.12,.75,z,.28,.13);
    if(level>=3) bevel(fabric,bx+1.33,.94,z,.1,.38,.43,.04);
  }

  // Rear-wall AC with intake slats, louvres and a status LED.
  const units=level>=4?2:1;
  for(let i=0;i<units;i++) {
    const x=cx+(i?1:-1)*(w/2-1.42), span=1.1+level*.19;
    bevel(level>=4?dark:ivory,x,1.75,back+.26,span,.52,.36,.06);
    for(let k=0;k<level+2;k++) box(0x5c6370,x,1.93-k*.035,back+.444,span-.22,.012,.016);
    box(dark,x,1.57,back+.45,span-.12,.085,.06);
    box(trim,x,1.55,back+.49,span-.14,.024,.09).rotation.x=.3;
    box(light,x+span*.37,1.69,back+.45,.11,.029,.014,true);
  }
  for(const side of [-1,1]) {
    const x=cx+side*(w/2-.63), z=vipRoomFront-.81;
    cylinder(dark,x,.087,z,.24,.11);
    cylinder(trim,x,.92,z,.039,1.65);
    for(let i=0;i<(level+1)/2;i++) {
      const lx=x+side*i*.2, y=1.76-i*.22;
      box(trim,(lx+x)/2,y,z,.08+i*.2,.04,.04);
      cylinder(light,lx,y,z,.124,.19+level*.035,true);
      cylinder(trim,lx,y+.1+level*.018,z,.13,.035);
    }
    if(level>=3) box(light,cx+side*(w/2-.19),.05,mid,.026,.014,d-.48,true);
  }
  // A media console, two social booths and a shared refreshments table.
  const drinks=(x:number,z:number,y:number)=>{
    cylinder(trim,x,y+.022,z,.23,.035);
    for(const side of [-1,1]) {
      cylinder(ivory,x+side*.106,y+.115,z,.069,.155);
      cylinder(0x582e21,x+side*.106,y+.196,z,.058,.009);
    }
  };
  for(const p of loungeFurniture(expansion,level)) {
    const {x,z,width:span}=p;
    if(p.kind==='console') {
      bevel(dark,x,.39,z,span,.66,.74,.06);
      bevel(trim,x,.74,z,span+.03,.06,.78);
      for(let i=0;i<6;i++) {
        const px=x+(i-2.5)*span/6;
        bevel(i===2||i===3?dark:fabric,px,.43,z+.38,span/6-.05,.46,.04,.015);
        box(trim,px,.55,z+.41,.18,.02,.03);
      }
      box(light,x,.123,z+.39,span-.13,.023,.018,true);
      for(const side of [-1,1]) {
        const px=x+side*(span/2-.33);
        bevel(dark,px,1.16,z,.4,.77,.41,.04);
        for(const y of [.98,1.31]) {
          cylinder(trim,px,y,z+.216,.135,.025).rotation.x=Math.PI/2;
          cylinder(0x232730,px,y,z+.23,.109,.028).rotation.x=Math.PI/2;
        }
      }
    } else if(p.kind==='tea') {
      for(const side of [-1,1]) bevel(trim,x+side*(span/2-.36),.24,z,.13,.4,.69);
      bevel(dark,x,.43,z,span,.1,.86,.05);
      bevel(level>=3?ivory:trim,x,.51,z,span,.065,.88,.03);
      drinks(x-.7,z,.545);
      bevel(fabric,x+.59,.563,z,.52,.04,.37,.015).rotation.y=.23;
      box(trim,x+.59,.588,z,.31,.012,.04).rotation.y=.23;
    } else if(p.kind==='suite'||p.kind==='bench') {
      const booth=p.kind==='suite', sz=z+(booth?.84:0);
      bevel(dark,x,.22,sz,2.25,.34,.91,.06);
      bevel(fabric,x,.75,sz+.35,2.24,.93,.23,.09).rotation.x=.1;
      for(const side of [-1,1]) {
        bevel(fabric,x+side*.48,.45,sz,.94,.21,.74,.085);
        bevel(trim,x+side*1.04,.55,sz,.15,.47,.9,.05);
        if(level>=2) bevel(side===1?trim:ivory,x+side*.67,.79,sz+.116,.4,.4,.18,.07).rotation.z=side*.23;
      }
      if(level>=4) box(light,x,.14,sz-.46,1.99,.023,.021,true);
      if(booth) {
        cylinder(dark,x,.085,z-.53,.34,.08);
        cylinder(trim,x,.38,z-.53,.085,.56);
        cylinder(level>=3?ivory:fabric,x,.7,z-.53,.59,.09);
        drinks(x,z-.53,.745);
      }
    } else {
      cylinder(dark,x,.31,z,.32,.55);
      cylinder(trim,x,.58,z,.35,.085);
      for(let i=0;i<7;i++) {
        const a=i*2.4, leaf=bevel(i%2?0x39735d:0x54946f,x+.2*Math.sin(a),1.01+i*.047,z+.2*Math.cos(a),.18,.96,.105,.047);
        leaf.rotation.order='YXZ';
        leaf.rotation.set(.52+i*.04,a,0);
      }
    }
  }
  // An additional conversation nook on the right at the higher tiers.
  if(level>=3) {
    const x=right-.78;
    bevel(dark,x,.22,cz,.98,.36,3.26);
    bevel(fabric,x+.36,.76,cz,.24,.9,3.24,.07);
    for(let i=-1;i<=1;i++) {
      bevel(fabric,x-.12,.47,cz+i*1.05,.78,.18,1.03,.06);
      if(level>=4) bevel(i===0?trim:ivory,x+.16,.78,cz+i*1.05,.23,.42,.52,.08).rotation.z=-.2;
    }
    if(level===5) {
      cylinder(trim,x-1.4,.32,cz,.14,.56);
      cylinder(ivory,x-1.4,.62,cz,.58,.07);
      cylinder(dark,x-1.4,.77,cz,.12,.24);
    }
  }
}

