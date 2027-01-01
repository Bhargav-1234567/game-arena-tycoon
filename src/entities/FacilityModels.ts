import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { FACILITY_LAYOUTS } from '../data/facility-layout.ts';
import { drawFittedText, loungeArtwork } from '../services/LoungeArtwork.ts';

export function buildFacilityModel(id: string): THREE.Group {
  const match = /^builtin:facility-(vending|food|arcade)-([1-5])$/.exec(id);
  if (!match) throw new Error(`Unknown facility model: ${id}`);
  const food = match[1] === 'food';
  const type = match[1] === 'arcade' ? 'arcade' : 'vending';
  const level = Number(match[2]);
  const { halfWidth, halfDepth, seat, controls } = FACILITY_LAYOUTS[type][level - 1];
  const group = new THREE.Group();
  group.name = id;
  const width = halfWidth * 2, depth = halfDepth * 2;
  const paint = (color: number, metalness = .12) => new THREE.MeshStandardMaterial({ color, metalness, roughness: .55 });
  const light = (color: number) => new THREE.MeshBasicMaterial({ color });
  const dark = paint(0x21242f), trim = paint(0xa5b0bb, .63);
  const colors = food ? [0x8d4b32, 0xa76531, 0x8c3957, 0x77482d, 0xb2865d] : type === 'vending' ? [0x345d5c, 0x315b8a, 0x905849, 0x485981, 0xd3dbe2] :
    [0xad5244, 0x294c82, 0x543366, 0xb63243, 0xb5c9de];
  const accents = type === 'vending' ? [0xa4e2d4, 0x78e9ff, 0xf8b867, 0xa09aff, 0x78f4e8] :
    [0xffc688, 0x87dcff, 0xe77aff, 0xff535b, 0x69e1ff];
  const body = paint(colors[level - 1]), glow = light(accents[level - 1]);
  const glass = new THREE.MeshStandardMaterial({
    color: 0xa9dcf7, transparent: true, opacity: .17, depthWrite: false, roughness: .22
  });
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number) => {
    const part = new THREE.Mesh(geometry, material);
    part.position.set(x, y, z);
    part.castShadow = !material.transparent && !(material instanceof THREE.MeshBasicMaterial);
    part.receiveShadow = !material.transparent;
    group.add(part);
    return part;
  };
  const box = (material: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number, corner = 0) =>
    add(corner ? new RoundedBoxGeometry(w, h, d, 1, Math.min(corner, w / 2, h / 2, d / 2)) :
      new THREE.BoxGeometry(w, h, d), material, x, y, z);
  const cylinder = (material: THREE.Material, r: number, h: number, x: number, y: number, z: number) =>
    add(new THREE.CylinderGeometry(r, r, h, 10), material, x, y, z);
  const label = (title: string, subtitle: string, w: number, h: number, x: number, y: number, z: number) => {
    const artwork = loungeArtwork(w, h, (ctx, aspect) => {
      ctx.fillStyle = '#182032';
      ctx.fillRect(0, 0, 512, 512);
      ctx.fillStyle = '#e6faff';
      ctx.textAlign = 'center';
      ctx.font = '900 105px system-ui';
      drawFittedText(ctx, aspect, title, 256, 255, 458);
      ctx.font = '700 61px system-ui';
      drawFittedText(ctx, aspect, subtitle, 256, 377, 431);
    });
    artwork.position.set(x, y, z);
    group.add(artwork);
  };

  if (food) {
    const height = [1.69, 1.83, 1.94, 1.85, 2.04][level - 1];
    const front = halfDepth - .028;
    const curved = level >= 3 ? .065 : .018;
    const bay = width * (level === 5 ? .87 : .69);
    const center = level === 5 ? 0 : -width * .09;
    const rows = [3, 4, 3, 4, 4][level - 1];
    const bayBottom = level === 5 ? .52 : .65;
    const bayTop = height - .25;
    const bayHeight = bayTop - bayBottom;
    const bayY = (bayTop + bayBottom) / 2;
    const shelf = paint(level >= 3 ? 0x687780 : 0x45424c);
    const warm = light(0xffdb9b);
    const packages = [paint(0xd68b3f), paint(0xd14c54), paint(0x6ba259), paint(0x627fbd)];
    const paper = paint(0xf2ddba);
    box(dark, width * .91, .09, depth * .92, 0, .045, 0, .02);
    box(body, width, height - .09, depth * .46, 0, (height + .09) / 2, -depth * .27, curved);
    box(dark, bay, bayHeight, .045, center, bayY, front - .20, .013);
    for (const side of [-1, 1]) {
      const rail = halfWidth - bay / 2 - side * center;
      const edge = side * (halfWidth - rail / 2);
      box(body, rail, height - .13, depth * .52, edge, (height + .13) / 2, front - depth * .26, curved);
    }
    box(body, width, bayBottom - .09, depth * .52, 0, (bayBottom + .09) / 2, front - depth * .26, curved);
    const headerFront = front + depth * .01;
    box(body, width, height - bayTop, depth * .54, 0, (height + bayTop) / 2, headerFront - depth * .27, curved);
    label(['SNACKS', 'CRUNCH STOP', 'FRESH BITES', 'SNACK MARKET', 'GOURMET BITES'][level - 1],
      ['COIN VENDOR', 'CHIPS & TREATS', 'CHILLED FOOD', 'SELF-SERVICE', 'LIFT DELIVERY'][level - 1],
      width * .84, .14, 0, height - .12, headerFront + .005);
    for (let row = 0; row < rows; row++) {
      const y = bayBottom + .026 + row * (bayHeight - .06) / rows;
      box(shelf, bay * .97, .026, .15, center, y, front - .10, .007);
      const columns = level === 3 ? 3 : 4;
      const pitch = bay / columns;
      for (let column = 0; column < columns; column++) {
        const x = center + (column + .5 - columns / 2) * pitch;
        const fresh = level === 3 || (level === 5 && row < 2);
        const packetHeight = fresh ? .07 : .128;
        const z = front - .09;
        box(packages[(row + column) % packages.length], pitch * .68, packetHeight, .075,
          x, y + .013 + packetHeight / 2, z, .009);
        box(paper, pitch * .44, fresh ? .035 : .022, .008, x, y + .058, z + .039, .003);
        if (level <= 2) box(trim, pitch * .47, .013, .018, x, y + .021, front - .043, .004);
      }
    }
    box(glass, bay * 1.025, bayHeight, .017, center, bayY, front, curved);
    if (level >= 2) box(warm, bay * .94, .016, .027, center, bayTop - .024, front - .031);
    const readerX = width * .38;
    if (level <= 2) {
      box(trim, .09, .12, .026, readerX, controls![0], front, .012);
      box(dark, .045, .012, .01, readerX, controls![0] + .024, front + .016);
      if (level === 2) for (let key = 0; key < 4; key++) {
        box(paper, .03, .021, .012, readerX, controls![0] - .09 - key * .031, front + .014, .004);
      }
    } else if (level === 3) {
      box(trim, .055, bayHeight * .66, .023, width * .30, bayY, front + .017, .01);
      box(glow, .08, .045, .019, readerX, controls![0], front + .02, .006);
    } else if (level === 4) {
      box(dark, width * .21, .39, .043, readerX, controls![0], front - .003, .022);
      box(glow, width * .15, .29, .017, readerX, controls![0] + .023, front + .024, .01);
    } else {
      box(dark, width * .69, .12, .039, 0, .43, front, .016);
      box(glow, width * .61, .058, .018, 0, .43, front + .021, .01);
      for (const side of [-1, 1]) box(warm, .018, bayHeight * .91, .022, side * bay * .46, bayY, front - .032);
    }
    const pickupY = level === 5 ? .24 : .39;
    box(dark, bay * (level <= 2 ? .71 : .90), .17, .034, center, pickupY, front, .02);
    box(level >= 4 ? warm : trim, bay * .60, .023, .028, center, pickupY - .07, front + .009, .006);
  } else if (type === 'vending') {
    const height = 1.72 + level * .058;
    const front = halfDepth - .026;
    const bay = width * .68, center = -width * .11;
    box(dark, width * .93, .076, depth * .9, 0, .038, 0, .017);
    box(body, width, height - .079, depth - .13, 0, (height + .079) / 2, -.065, .026);
    box(dark, bay, .93, .021, center, 1.14, front - .14, .015);
    box(body, width * .22, height * .76, .11, width * .38, height * .46, front - .057, .018);
    const names = ['COLD DRINKS', 'SODA STATION', 'HOT BREW', 'DRINK MARKET', 'REFRESH BAR'];
    label(names[level - 1], 'DRINK VENDING', width * .91, .18, 0, height - .13, front + .013);
    if (level === 3) {
      box(trim, bay * .71, .13, .105, center, 1.34, front - .085, .012);
      cylinder(trim, .028, .095, center, 1.255, front - .073);
      box(dark, bay * .75, .044, .14, center, .91, front - .066, .009);
      cylinder(paint(0xead7bd), .068, .15, center, 1.008, front - .064);
    } else {
      const stock = [paint(0xe76e59), paint(0x50b9a9), paint(0xe4b448), paint(0x70a7de)];
      const shelves = level >= 4 ? 4 : 3;
      for (let row = 0; row < shelves; row++) {
        const y = .74 + row * (.70 / shelves);
        box(trim, bay * .97, .024, .13, center, y, front - .068);
        const columns = level >= 4 ? 5 : 4;
        for (let column = 0; column < columns; column++) {
          const x = center + (column + .5 - columns / 2) * bay / columns;
          const material = stock[(row + column + level) % stock.length];
          if (level === 1 || row % 2 === 0) {
            cylinder(material, .032, .109, x, y + .068, front - .061);
            cylinder(trim, .022, .012, x, y + .127, front - .061);
          } else box(material, .067, .104, .042, x, y + .065, front - .064, .007);
        }
      }
      box(glass, bay, .93, .018, center, 1.14, front + .009, .014);
    }
    box(dark, bay * .81, .16, .028, center, .44, front + .005, .017);
    box(trim, bay * .62, .029, .029, center, .392, front + .011, .008);
    box(dark, .13, level >= 4 ? .32 : .132, .028, width * .37, controls![0], front + .007, .015);
    box(glow, .082, level >= 4 ? .22 : .047, .011, width * .37, controls![0] + .022, front + .024, .008);
    if (level >= 2) box(glow, bay, .015, .018, center, 1.62, front + .011);
    if (level >= 4) box(glow, .011, 1.46, .02, -halfWidth + .035, .88, front + .006);
    if (level === 5) box(glow, width * .88, .024, .026, 0, .102, front + .007);
  } else {
    const racing = !!seat;
    const deckY = controls![0] - .045;
    const screenZ = racing ? -.50 : -.092;
    const height = racing ? 1.52 + (level - 4) * .14 : 1.63 + level * .05;
    const panelH = racing ? (level === 5 ? .425 : .365) : .46;
    const panelY = height - .38;
    if (!racing) {
      box(dark, width, .065, depth, 0, .033, 0, .018);
      box(body, width * .85, deckY - .06, depth * .84, 0, (deckY + .06) / 2, -.04, .024);
      for (const side of [-1, 1]) {
        box(body, .051, height - deckY, .25, side * (halfWidth - .043), (height + deckY) / 2, screenZ, .017);
        if (level >= 2) box(glow, .013, height - deckY - .06, .018, side * (halfWidth - .043), (height + deckY) / 2, screenZ + .13);
      }
    }
    box(dark, width * .9, panelH + .07, .10, 0, panelY, screenZ, .022);
    const monitor = loungeArtwork(width * .79, panelH, (ctx, aspect) => {
      const sky = ctx.createLinearGradient(0, 0, 0, 512);
      sky.addColorStop(0, '#24204d');
      sky.addColorStop(1, '#407597');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, 512, 512);
      ctx.fillStyle = '#141c2f';
      ctx.beginPath();
      ctx.moveTo(223, 234); ctx.lineTo(284, 234); ctx.lineTo(488, 512); ctx.lineTo(15, 512); ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#79d6f8';
      ctx.fillRect(251, 260, 10, 252);
      ctx.fillStyle = '#fff7ff';
      ctx.textAlign = 'center';
      ctx.font = '800 67px system-ui';
      drawFittedText(ctx, aspect, racing ? 'LAP 01' : 'INSERT COIN', 256, 142, 460);
    });
    monitor.position.set(0, panelY, screenZ + .052);
    group.add(monitor);
    if (!racing) {
      box(body, width * .97, .14, .29, 0, height - .073, screenZ, .019);
      label(['PIXEL PLAY', 'DUEL STATION', 'NEON VECTOR'][level - 1],
        'ZONE ARCADE', width * .83, .13, 0, height - .071, screenZ + .147);
    }

    if (racing) {
      const [x, y, z] = seat;
      const [wheelY, reach] = controls!;
      const wheelZ = z - reach;
      for (const side of [-1, 1]) {
        box(dark, .082, .075, depth * .9, side * (halfWidth - .074), .073, -.02, .018);
        box(body, .062, .053, depth * .61, side * (halfWidth - .072), .119, .13, .015);
        box(dark, .095, .061, .123, side * (halfWidth - .074), .032, halfDepth - .135, .019);
        box(dark, .095, .061, .123, side * (halfWidth - .074), .032, -halfDepth + .135, .019);
        const riser = box(level === 5 ? trim : dark, .047, panelY - .16, .071, side * width * .24, panelY / 2 + .056, screenZ - .031, .012);
        riser.rotation.x = -.065;
        if (level === 5) box(glow, .012, .012, .54, side * (halfWidth - .03), .101, .124);
      }
      box(dark, width * .74, .052, .32, 0, .127, -.418, .016).rotation.x = -.16;
      for (const px of [-.115, .035, .156]) box(trim, .055, .102, .044, px, .197, -.452, .012).rotation.x = -.21;
      box(trim, width * .78, .055, .12, 0, .265, .335, .012);
      box(dark, .28, y - .33, .31, x, (y + .18) / 2, z, .019);
      box(dark, .42, .082, .36, x, y - .041, z, .029);
      for (const side of [-1, 1]) {
        box(body, .072, .097, .32, side * .19, y - .021, z, .027).rotation.y = side * .13;
      }
      const back = box(body, .44, .46, .09, x, y + .196, halfDepth - .123, .042);
      back.rotation.x = .19;
      box(dark, .32, .40, .081, x, y + .205, halfDepth - .168, .038).rotation.x = back.rotation.x;
      if (level === 5) {
        box(dark, .222, .127, .086, x, y + .463, halfDepth - .07, .038);
        box(glow, width * .73, .012, .017, 0, panelY - panelH * .54, screenZ + .057);
      }
      box(body, .27, wheelY - .20, .24, 0, wheelY / 2 + .061, -.289, .024).rotation.x = -.11;
      box(dark, .48, .117, .24, 0, wheelY - .032, wheelZ - .106, .025);
      const wheel = add(new THREE.TorusGeometry(.137, .019, 10, 30), dark, 0, wheelY, wheelZ);
      wheel.rotation.x = -.12;
      box(body, .18, .048, .026, 0, wheelY, wheelZ, .01);
      box(trim, .072, .055, .034, 0, wheelY, wheelZ + .009, .011);
    } else {
      box(body, width * .94, .082, depth * .55, 0, deckY, halfDepth - depth * .28, .015);
      for (const x of level === 2 ? [-.25, .13] : [-.15]) {
        cylinder(trim, .012, .06, x, deckY + .058, halfDepth - .08);
        add(new THREE.SphereGeometry(.025, 10, 8), glow, x, deckY + .095, halfDepth - .08);
        for (const dx of [.091, .143]) cylinder(glow, .017, .013, x + dx, deckY + .048, halfDepth - .057);
      }
      if (level === 3) box(glow, width * .85, .013, .017, 0, .115, halfDepth - .012);
    }
  }
  return group;
}
