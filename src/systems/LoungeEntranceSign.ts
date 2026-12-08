import { Group, Mesh, BoxGeometry, MeshStandardMaterial } from 'three';
import { NAVIGATION } from '../data/world-layout.ts';
import { drawFittedText, loungeArtwork } from '../services/LoungeArtwork.ts';

export class LoungeEntranceSign {
  readonly group = new Group();
  private readonly openFace = this.face('OPEN', '#164d43', '#92ffda');
  private readonly closedFace = this.face('CLOSED', '#532d39', '#ffd2a6');

  constructor() {
    this.group.name = 'Lounge hours sign';
    this.group.position.set(NAVIGATION.doorX, 1.96, NAVIGATION.doorZ + .29);
    const material = new MeshStandardMaterial({ color: 0x433544, roughness: .6 });
    this.group.add(new Mesh(new BoxGeometry(1.23, .40, .07), material));
    for (const x of [-.43, .43]) {
      const hanger = new Mesh(new BoxGeometry(.023, .24, .025), material);
      hanger.position.set(x, .25, 0);
      this.group.add(hanger);
    }
    this.group.add(this.openFace, this.closedFace);
  }

  private face(label: string, background: string, ink: string) {
    const mesh = loungeArtwork(1.19, .36, (ctx, aspect) => {
      ctx.fillStyle = background;
      ctx.fillRect(0, 0, 512, 512);
      ctx.strokeStyle = ink;
      ctx.lineWidth = 12;
      ctx.strokeRect(18, 26, 476, 460);
      ctx.fillStyle = ink;
      ctx.font = '900 332px system-ui';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      drawFittedText(ctx, aspect, label, 256, 270, 434);
    });
    mesh.position.z = .039;
    return mesh;
  }

  update(open: boolean, prompt: boolean, elapsed: number): void {
    this.openFace.visible = open;
    this.closedFace.visible = !open;
    this.group.scale.setScalar(prompt ? 1.07 + Math.sin(elapsed * 3.8) * .07 : 1);
  }
}
