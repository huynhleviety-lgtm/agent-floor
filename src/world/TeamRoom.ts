import { BoxGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry } from 'three';
import { PICK_LAYER } from './Character';
import type { Agent, Team } from '../../shared/protocol';
import { disposeKit, Kit } from './kit';
import { clay, G } from './materials';
import { COMPANY } from '../../shared/company';
import { slug } from '../../shared/protocol';
import { hash, STATUS_COLORS, teamAccent, teamColor, type ThemeName } from './palette';
import { CORRIDOR, OFFICE_D, type RoomLayout } from './layout';
import {
  armchair,
  beanbag,
  bookshelf,
  boxes,
  clock,
  coatRack,
  credenza,
  fileCabinet,
  floorGeo,
  floorLamp,
  hangingPlant,
  M,
  pendant,
  plantSmall,
  plantTall,
  poster,
  rand,
  reseed,
  serverRack,
  sideTable,
  trashBin,
  waterCooler,
} from './props';
import { carpetTiles } from './textures';
import { fit, makeCanvas, MONO_FONT, UI_FONT, wrap } from './text';

const boardGeo = new PlaneGeometry(1.5, 0.95);
const hitMat = new MeshBasicMaterial({ visible: false });

/**
 * One team's office inside the building. Owns the carpet, furniture, the
 * rolling whiteboard with the team's task, and door signs. Walls belong to
 * the Building. Desks and characters are added to `floor` by the World.
 */
export class TeamRoom {
  readonly root = new Group();
  readonly id: string;
  /** Room-local container for desks and characters. */
  readonly floor = new Group();
  private decor: Group | null = null;
  private carpetMat: MeshStandardMaterial;
  private rugMat: MeshStandardMaterial;
  private signTex = makeCanvas(1024, 192);
  private decalTex = makeCanvas(1024, 256);
  private boardTex = makeCanvas(768, 480);
  private signMat: MeshBasicMaterial;
  private decalMat: MeshBasicMaterial;
  private boardMat: MeshStandardMaterial;
  private dynamic = new Group();
  private hue: number;
  private shapeKey = '';
  private boardKey = '';
  private signKey = '';
  private w = 0;
  private d = OFFICE_D;

  constructor(team: Team, theme: ThemeName) {
    this.id = team.id;
    this.hue = team.hue;
    this.carpetMat = new MeshStandardMaterial({ map: carpetTiles(), roughness: 1 });
    this.rugMat = new MeshStandardMaterial({ roughness: 1 });
    this.signMat = new MeshBasicMaterial({ map: this.signTex.texture, transparent: true });
    this.decalMat = new MeshBasicMaterial({ map: this.decalTex.texture, transparent: true, depthWrite: false, opacity: 0.9 });
    this.boardMat = new MeshStandardMaterial({ map: this.boardTex.texture, roughness: 0.5 });
    this.root.add(this.dynamic, this.floor);
    this.root.userData.teamId = team.id;
    this.setTheme(theme);
  }

  layout(room: RoomLayout) {
    this.root.position.set(room.x, room.y, room.z);
    this.root.rotation.y = room.yaw;
    const shape = `${room.w.toFixed(2)}|${room.podLeft.toFixed(2)}|${room.podRight.toFixed(2)}|${room.hasLead}|${room.side}|${room.doorX.toFixed(2)}`;
    if (shape === this.shapeKey) return;
    this.shapeKey = shape;
    this.w = room.w;
    this.d = room.d;
    this.furnish(room);
  }

  /** Lay out furniture around the desk pod. Deterministic per team, so it never reshuffles. */
  private furnish(r: RoomLayout) {
    if (this.decor) disposeKit(this.decor);
    for (const c of this.dynamic.children) if (c instanceof Mesh && c.geometry !== boardGeo) c.geometry.dispose();
    this.dynamic.clear();
    reseed(hash(this.id));
    const k = new Kit();
    const { w, d } = r;
    const back = -d / 2;
    const front = d / 2;
    const podW = r.podRight - r.podLeft;
    const podC = (r.podLeft + r.podRight) / 2;
    const leadLane = r.hasLead ? r.podLeft - 2.05 : r.podLeft - 0.6;
    const lane = r.podRight + 0.85;

    // Floor: carpet tiles in the team colour, a rug under the pod.
    k.add(floorGeo(w, d, 1.0), this.carpetMat, 0, 0.008, 0, { cast: false });
    const rugW = podW + (r.hasLead ? 3.2 : 1.4);
    const rugX = r.hasLead ? podC - 1.0 : podC;
    k.add(G.rbox(rugW, 0.012, 4.6, 0.04), this.rugMat, rugX, 0.014, -0.1, { cast: false });

    // Back wall: credenza with printer, art leaning on it, a clock above (tall wall only).
    const credW = Math.min(2.4, Math.max(1.4, podW - 0.4));
    credenza(k, podC, back + 0.32, 0, credW);
    poster(k, podC + credW / 2 - 0.35, 1.07, back + 0.18, 0, Math.floor(rand() * 6), 0.42, 0.56);
    if (r.side === 'north') clock(k, podC - 0.6, 2.72, back + 0.03, 0);

    // Back-left: the rolling whiteboard, angled so the camera can read it.
    const bx = -w / 2 + 1.25;
    const bz = back + 1.25;
    const boardYaw = 0.55 - r.yaw;
    k.push(bx, 0, bz, boardYaw);
    k.add(G.rbox(1.6, 1.05, 0.05, 0.02), M.steel(), 0, 1.35, 0);
    for (const s of [-1, 1]) {
      k.add(G.cyl(0.02, 0.02, 1.4, 8), M.steel(), s * 0.78, 0.7, 0);
      k.add(G.box(0.05, 0.03, 0.5), M.steel(), s * 0.78, 0.05, 0);
    }
    k.add(G.box(1.3, 0.03, 0.08), M.steel(), 0, 0.8, 0.05);
    k.add(G.box(0.12, 0.02, 0.02), M.charcoal(), -0.3, 0.83, 0.05, { cast: false });
    k.pop();
    const board = new Mesh(boardGeo, this.boardMat);
    board.position.set(bx, 1.35, bz);
    board.rotation.y = boardYaw;
    board.translateZ(0.028);
    this.dynamic.add(board);

    // Left side: bookshelf against the partition, file cabinet, reading nook.
    const leftEdge = -w / 2;
    const leftRoom = leadLane - leftEdge;
    if (leftRoom > 1.2) {
      bookshelf(k, leftEdge + 0.22, -0.9, Math.PI / 2, 1.5, 1.9);
      fileCabinet(k, leftEdge + 0.32, 0.45, Math.PI / 2);
      if (leftRoom > 2.0) {
        armchair(k, leftEdge + 1.0, front - 1.7, Math.PI * 0.75);
        sideTable(k, leftEdge + 0.45, front - 1.05);
        floorLamp(k, leftEdge + 0.4, front - 2.45);
      } else {
        plantTall(k, leftEdge + 0.45, front - 1.0);
      }
    }
    coatRack(k, leftEdge + 0.45, front - 0.45);

    // Right side: past the walking lane.
    const rightEdge = w / 2;
    const rightRoom = rightEdge - lane;
    if (rightRoom > 0.9) {
      const rx = rightEdge - 0.45;
      if (rand() > 0.55) serverRack(k, rightEdge - 0.4, back + 0.55, -Math.PI / 2);
      else plantTall(k, rx, back + 0.5);
      waterCooler(k, rightEdge - 0.3, -0.6, -Math.PI / 2);
      if (rightRoom > 1.6) {
        beanbag(k, rightEdge - 0.9, front - 1.6);
        boxes(k, rightEdge - 0.45, 0.9, 0.2);
      }
      plantTall(k, rx, front - 0.5);
    } else {
      plantTall(k, w / 2 - 0.4, back + 0.45);
    }

    // Lights over the pod and the lead desk.
    const cols = Math.max(1, Math.round(podW / 1.95));
    const accentLamp = teamAccent(this.hue).getStyle();
    for (let i = 0; i < cols; i++) pendant(k, r.podLeft + 1.95 * (i + 0.5), 0, 2.35, i % 2 ? '#22252b' : accentLamp);
    if (r.hasLead) pendant(k, r.podLeft - 0.6, 0, 2.35, accentLamp);
    hangingPlant(k, podC + podW / 2 + 0.3, back + 1.0, 2.0);

    // Bins at the ends of the pod, a few small plants.
    trashBin(k, r.podRight + 0.3, 1.9);
    trashBin(k, r.podLeft - 0.3, -1.9);
    plantSmall(k, leftEdge + 0.3, 1.07, -0.3);

    // Door signs: above the door on both faces of the corridor wall.
    const signGeo = new PlaneGeometry(1.7, 0.32);
    const outer = new Mesh(signGeo, this.signMat);
    outer.position.set(r.doorX, 2.8, front + 0.1);
    const inner = new Mesh(signGeo, this.signMat);
    inner.position.set(r.doorX, 2.8, front - 0.1);
    inner.rotation.y = Math.PI;
    // The team name painted on the corridor floor, readable from the default camera.
    // Picking: one invisible slab for the whole office.
    const hit = new Mesh(new BoxGeometry(w, 0.1, d), hitMat);
    hit.position.y = 0.05;
    hit.layers.set(PICK_LAYER);
    this.dynamic.add(hit);

    const decal = new Mesh(new PlaneGeometry(3.2, 0.8), this.decalMat);
    decal.rotation.order = 'YXZ';
    decal.rotation.set(-Math.PI / 2, -r.yaw, 0);
    decal.position.set(r.doorX - 1.9 > -w / 2 ? r.doorX - 1.9 : 0, 0.02, front + CORRIDOR * 0.28);
    decal.renderOrder = 1;
    this.dynamic.add(outer, inner, decal);

    const dept = COMPANY.departments.find((x) => slug(x.name) === this.id);
    if (dept) departmentDecor(k, dept.decor, (podC + w / 2) / 2, back + (r.side === 'south' ? 0.45 : 0.06), r.side === 'south');
    this.decor = k.build();
    this.root.add(this.decor);
    this.root.traverse((o) => {
      if (o !== this.floor && !isUnder(o, this.floor)) o.userData.teamId = this.id;
    });
    this.signKey = '';
    this.boardKey = '';
  }

  setTheme(theme: ThemeName) {
    const night = theme === 'dark';
    this.carpetMat.color.copy(teamColor(this.hue, theme));
    this.rugMat.color.copy(teamAccent(this.hue)).multiplyScalar(night ? 0.35 : 0.75);
    this.signKey = '';
    this.boardKey = '';
  }

  /** Redraw signs and the whiteboard when their content changes. */
  refresh(team: Team, agents: Agent[], dark: boolean) {
    const signKey = `${team.name}|${agents.length}|${dark}`;
    if (signKey !== this.signKey) {
      this.signKey = signKey;
      const accent = teamAccent(team.hue).getStyle();
      // Door sign: dark plate, light text.
      {
        const { ctx, canvas, texture } = this.signTex;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = '#1e2430';
        ctx.beginPath();
        ctx.roundRect(4, 4, canvas.width - 8, canvas.height - 8, 28);
        ctx.fill();
        ctx.fillStyle = accent;
        ctx.beginPath();
        ctx.roundRect(36, 56, 80, 80, 18);
        ctx.fill();
        ctx.fillStyle = '#f4f6f8';
        ctx.font = `700 86px ${UI_FONT}`;
        ctx.textBaseline = 'middle';
        ctx.fillText(fit(ctx, team.name, canvas.width - 190), 150, 100);
        texture.needsUpdate = true;
      }
      // Floor decal: big letters, no plate.
      {
        const { ctx, canvas, texture } = this.decalTex;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = accent;
        ctx.globalAlpha = 0.9;
        ctx.beginPath();
        ctx.roundRect(12, 74, 22, 116, 11);
        ctx.fill();
        ctx.fillStyle = dark ? 'rgba(232,236,242,0.78)' : 'rgba(30,36,48,0.72)';
        ctx.font = `800 104px ${UI_FONT}`;
        ctx.textBaseline = 'alphabetic';
        ctx.fillText(fit(ctx, team.name.toUpperCase(), 960), 60, 160);
        ctx.font = `600 38px ${MONO_FONT}`;
        ctx.fillText(`${agents.length} ${agents.length === 1 ? 'AGENT' : 'AGENTS'}`, 64, 222);
        ctx.globalAlpha = 1;
        texture.needsUpdate = true;
      }
    }

    const statuses = agents.map((a) => a.status).join(',');
    const boardKey = `${team.task}|${statuses}`;
    if (boardKey !== this.boardKey) {
      this.boardKey = boardKey;
      const { ctx, canvas, texture } = this.boardTex;
      ctx.fillStyle = '#fbfcfd';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#8a94a6';
      ctx.font = `600 34px ${UI_FONT}`;
      ctx.textBaseline = 'alphabetic';
      ctx.fillText('Working on', 36, 66);
      ctx.fillStyle = '#1e2430';
      ctx.font = `700 54px ${UI_FONT}`;
      const lines = wrap(ctx, team.task || 'No task posted yet', canvas.width - 72, 3);
      lines.forEach((l, i) => ctx.fillText(l, 36, 136 + i * 62));
      // Marker doodle: a hand-drawn underline.
      ctx.strokeStyle = teamAccent(team.hue).getStyle();
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(36, 136 + lines.length * 62 - 30);
      ctx.quadraticCurveTo(200, 136 + lines.length * 62 - 22, 360, 136 + lines.length * 62 - 32);
      ctx.stroke();
      // One magnet per agent, coloured by status.
      agents.forEach((a, i) => {
        const x = 56 + i * 54;
        if (x > canvas.width - 30) return;
        ctx.fillStyle = STATUS_COLORS[a.status];
        ctx.beginPath();
        ctx.arc(x, 420, 19, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        ctx.beginPath();
        ctx.arc(x - 6, 414, 6, 0, Math.PI * 2);
        ctx.fill();
      });
      texture.needsUpdate = true;
    }
  }

  get center() {
    return this.root.position;
  }

  get size() {
    return { w: this.w, d: this.d };
  }

  dispose() {
    if (this.decor) disposeKit(this.decor);
    this.root.removeFromParent();
    for (const m of [this.carpetMat, this.rugMat, this.signMat, this.decalMat, this.boardMat]) m.dispose();
    for (const t of [this.signTex, this.decalTex, this.boardTex]) t.texture.dispose();
  }
}

function isUnder(o: { parent: unknown }, ancestor: object) {
  let p = o.parent as { parent: unknown } | null;
  while (p) {
    if (p === ancestor) return true;
    p = p.parent as { parent: unknown } | null;
  }
  return false;
}

/** One recognisable wall feature per department, on the back wall so walking paths stay clear. */
function departmentDecor(k: Kit, kind: string, x: number, z: number, easel: boolean) {
  const frame = (w: number, h: number, y: number, face: string, dx = 0) => {
    k.add(G.box(w + 0.08, h + 0.08, 0.04), M.charcoal(), x + dx, y, z);
    // South offices have a low cut-away back wall, so their pieces stand on legs.
    if (easel) for (const lx of [-w / 2 + 0.05, w / 2 - 0.05]) k.add(G.box(0.04, y - h / 2, 0.04), M.charcoal(), x + dx + lx, (y - h / 2) / 2, z - 0.03);
    k.add(G.box(w, h, 0.02), clay(face), x + dx, y, z + 0.03, { cast: false });
  };
  const bars = (heights: number[], y: number, color: string) =>
    heights.forEach((h, i) => k.add(G.box(0.12, h, 0.01), clay(color), x - 0.45 + i * 0.18, y - 0.3 + h / 2, z + 0.05, { cast: false }));
  switch (kind) {
    case 'executive': // company plaque and a framed product photo
      frame(1.3, 0.5, 2.05, '#2e4a3a');
      k.add(G.box(0.9, 0.06, 0.01), clay('#a06a3b'), x, 2.05, z + 0.05, { cast: false });
      frame(0.6, 0.45, 1.4, '#c9a77f', -0.9);
      break;
    case 'command': // video wall
      for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) frame(0.55, 0.32, 1.55 + r * 0.38, c === 1 && r === 1 ? '#1f6f4a' : '#14303f', -0.6 + c * 0.6);
      break;
    case 'finance': // revenue chart on a wall screen
      frame(1.3, 0.75, 1.8, '#14181f');
      bars([0.2, 0.32, 0.27, 0.42, 0.5], 1.8, '#d99a1e');
      break;
    case 'sales': // floating shelf with miniature furniture samples
      k.add(G.box(1.5, 0.04, 0.25), M.woodDark(), x, 1.5, z + 0.12);
      if (easel) for (const lx of [-0.7, 0.7]) k.add(G.box(0.04, 1.5, 0.04), M.charcoal(), x + lx, 0.75, z + 0.12);
      k.add(G.box(0.3, 0.2, 0.2), M.wood(), x - 0.5, 1.62, z + 0.12);
      k.add(G.box(0.18, 0.3, 0.18), M.woodDark(), x, 1.67, z + 0.12);
      k.add(G.box(0.35, 0.12, 0.2), clay('#3f7f7a'), x + 0.5, 1.58, z + 0.12);
      frame(1.2, 0.5, 2.1, '#a06a3b');
      break;
    case 'procurement': // wood species sample board
      frame(1.3, 0.8, 1.8, '#e6e8ec');
      ['#c9a77f', '#8c6a4a', '#e0c9a0', '#6b4a32', '#b88a5a', '#d8b98c'].forEach((c, i) =>
        k.add(G.box(0.34, 0.28, 0.02), clay(c), x - 0.42 + (i % 3) * 0.42, 1.98 - Math.floor(i / 3) * 0.36, z + 0.06, { cast: false }));
      break;
    case 'hr': // notice board with pinned sheets
      frame(1.4, 0.9, 1.75, '#c9a26b');
      for (let i = 0; i < 5; i++) k.add(G.box(0.3, 0.38, 0.01), M.paper(), x - 0.5 + (i % 3) * 0.48, 1.95 - Math.floor(i / 3) * 0.42, z + 0.06, { cast: false });
      break;
    case 'design': // technical drawings
      frame(0.7, 0.9, 1.75, '#dbe7f2', -0.45);
      frame(0.7, 0.9, 1.75, '#dbe7f2', 0.45);
      for (const dx of [-0.45, 0.45]) k.add(G.box(0.5, 0.02, 0.01), clay('#2f5f8f'), x + dx, 1.8, z + 0.06, { cast: false });
      break;
    case 'production': // production schedule board
      frame(1.6, 0.8, 1.8, '#f4f5f7');
      for (let r = 0; r < 4; r++) k.add(G.box(0.3 + ((r * 37) % 5) * 0.2, 0.1, 0.01), clay(['#a06a3b', '#2e4a3a', '#7fa6c9', '#d99a1e'][r]), x - 0.5 + r * 0.12, 2.05 - r * 0.17, z + 0.06, { cast: false });
      break;
    case 'quality': // certificates
      for (let i = 0; i < 3; i++) frame(0.4, 0.55, 1.8, '#fbfaf6', -0.55 + i * 0.55);
      break;
    case 'export': // shipping lanes map
      frame(1.6, 0.85, 1.8, '#a9c9dc');
      for (const [dx, dy, s] of [[-0.45, 0.1, 0.35], [0.05, 0.2, 0.3], [0.5, -0.15, 0.25]] as const)
        k.add(G.box(s, s * 0.6, 0.01), clay('#79a86b'), x + dx, 1.8 + dy, z + 0.06, { cast: false });
      break;
    case 'warehouse': // stock status board
      frame(1.2, 0.7, 1.8, '#14181f');
      bars([0.45, 0.3, 0.12, 0.38, 0.22], 1.8, '#5e9a77');
      break;
  }
}
