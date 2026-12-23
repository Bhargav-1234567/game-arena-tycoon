import { CanvasTexture, SRGBColorSpace } from 'three';
import { arenaScore, arenaTeams, showPhase, showTime, type ArenaState } from '../data/TournamentArena.ts';

export class HallBroadcast {
  private readonly canvas = document.createElement('canvas');
  readonly texture = new CanvasTexture(this.canvas);
  private lastFrame = '';

  constructor() {
    this.canvas.width = 512;
    this.canvas.height = 288;
    this.texture.colorSpace = SRGBColorSpace;
  }

  update(arena: ArenaState): void {
    const time = showTime(arena);
    const match = arena.active ?? arena.last;
    const playing = !!arena.active && time>=180 && time<375;
    const frame = [match?.teams?.[0].name,match?.teams?.[1].name,showPhase(arena),playing?Math.floor(time*10):0].join('/');
    if (frame===this.lastFrame) return;
    this.lastFrame=frame;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) return;
    const [left,right]=arenaTeams(match);
    const [a,b]=match ? arenaScore(match) : [0,0];
    const rect = (color:string,x:number,y:number,w:number,h:number) => {
      ctx.fillStyle=color;
      ctx.fillRect(x,y,w,h);
    };
    const caption = (label:string,x:number,y:number,font:string,color:string) => {
      ctx.textAlign='center';
      ctx.font=font;
      ctx.fillStyle=color;
      ctx.fillText(label,x,y);
    };
    rect('#111a2b',0,0,512,288);
    rect(left.color,0,0,256,4);
    rect(right.color,256,0,256,4);
    caption(left.name.toUpperCase(),106,25,'bold 16px system-ui',left.color);
    caption(right.name.toUpperCase(),406,25,'bold 16px system-ui',right.color);
    caption(a+' : '+b,256,26,'bold 22px system-ui','#f4f6fa');

    if (playing) {
      const start = time>=315 ? 315 : time>=255 ? 255 : 180;
      const elapsed=time-start;
      const round=time>=315?2:time>=255?1:0;
      const replay=(time>=240 && time<255) || (round===2 && match!.rounds.length===2);
      const mark = replay ? (elapsed%12)/12 : Math.min(1,elapsed/60);
      const winner=match!.rounds[Math.min(round,match!.rounds.length-1)];
      rect('#243044',32,39,448,215);
      for (let tile=0;tile<14;tile++) rect('#303d51',38+tile*31,44,1,204);
      for (let tile=0;tile<7;tile++) rect('#303d51',38,54+tile*31,435,1);
      for(const [x,y,w,h] of [[132,68,75,46],[305,68,75,46],[132,180,75,46],[305,180,75,46],
        [235,84,42,28],[235,184,42,28],[82,130,42,34],[388,130,42,34]]) {
        rect('#10192a',x,y+4,w,h);
        rect('#607187',x,y,w,h);
        rect('#3f4e65',x+3,y+3,w-6,h-6);
      }
      const control=winner===0?left.color:right.color;
      rect('#162435',230,122,52,47);
      rect(mark>.76?control:'#718397',232,124,48,43);
      rect('#26374c',236,128,40,35);
      for(let side=0;side<2;side++) {
        const team=side===0?left:right;
        for(let i=0;i<4;i++) {
          const speed=elapsed*(1.7+i*.21);
          const incursion=mark*(side===winner?84:57);
          const x=(side===0?1:-1)*(61-incursion+Math.sin(speed*.24+i)*23)+256;
          const y=55+i*59+Math.sin(speed*.59+i*2)*14;
          rect('#10192a',x-4,y-4,12,12);
          rect(team.color,x-2,y-2,8,8);
          if ((speed+i*.8)%1.5<.23) {
            const direction=side===0?1:-1;
            for(let dot=1;dot<=4;dot++) rect(team.color,x+direction*(7+dot*4),y+(dot%2),2,2);
          }
        }
      }
      caption(replay?'REPLAY': 'LIVE  ·  '+showPhase(arena).toUpperCase(),256,274,'bold 15px system-ui','#9ce8ff');
    } else {
      rect('#202d42',28,47,456,204);
      caption(match ? showPhase(arena).toUpperCase() : 'TOURNAMENT BROADCAST',256,156,
        'bold 24px system-ui','#dbeaff');
    }
    this.texture.needsUpdate=true;
  }

  dispose(): void { this.texture.dispose(); }
}

