import type { Agent, Team, WorldState } from '../../shared/protocol';
import { slug } from '../../shared/protocol';
import { COMPANY } from '../../shared/company';

// One building. Units are roughly metres.
//
//   z-   ┌───────┬────────┬────────┬─────────┬─────────┐  north wing (tall windows)
//        │       │ office │ office │ meeting │ kitchen │
//        │ lobby ├────────┴────────┴─────────┴─────────┤
//   door ▸       │              corridor               │
//        │       ├────────┬────────┬───────────────────┤
//        │       │ office │ office │      lounge       │  south wing (cut-away wall)
//   z+   └───────┴────────┴────────┴───────────────────┘
//        x-                                          x+
//
// Offices are laid out in their own frame: the door side (+Z) faces the corridor.
// North offices have yaw 0, south offices are turned around (yaw PI).

export const DESK_PITCH = 1.95;
export const SEAT_Z = 1.22;
export const OFFICE_D = 8.2;
export const CORRIDOR = 3.4;
export const WALL_H = 3.0;
const LEAD_SPACE = 2.7;
const LEFT_ROOM = 2.2; // bookshelf, reading nook, coat rack
const RIGHT_ROOM = 3.0; // walking lane, water cooler, plants
const LOBBY_W = 10;
const KITCHEN_W = 7.5;
const MEETING_W = 6.5;
const LOUNGE_W = 9;
export const LOBBY_WIDTH = LOBBY_W;
export const BUILDING_X0 = -24;
/** Static sections of the shell are built in fixed-width segments and cached. */
export const SEGMENT = 13.2;

/** Storey height (floor to floor), metres. */
export const FLOOR_H = 3.8;
const DEPTH_ALL = CORRIDOR + OFFICE_D * 2;
/**
 * The stair core sits along the south side of the lobby: a switchback whose flights
 * alternate between two lanes so no flight ever runs under another. Lane 0 climbs east,
 * lane 1 climbs west. Flight k (from floor k to k+1) uses lane k % 2.
 */
export const STAIR = {
  xa: BUILDING_X0 + 2.6,
  xb: BUILDING_X0 + 2.6 + 6.3,
  lanes: [DEPTH_ALL / 2 - 1.15, DEPTH_ALL / 2 - 2.75] as const,
  width: 1.4,
};
/** A path point: x, z and optionally y (height above the frame it is expressed in). */
export type P = [number, number] | [number, number, number];

/** Opening in the slab of `floor` that the flight arriving from below passes through. */
export function stairHole(floor: number): Rect | null {
  if (floor < 1) return null;
  const lane = (floor - 1) % 2;
  const run = STAIR.xb - STAIR.xa;
  const [a, b] = lane === 0 ? [STAIR.xa + run * 0.3, STAIR.xb + 0.25] : [STAIR.xa - 0.25, STAIR.xb - run * 0.3];
  return { x: (a + b) / 2, z: STAIR.lanes[lane], w: b - a, d: STAIR.width + 0.1 };
}

/**
 * World-space route between two floors through the stair core, from the corridor end
 * of floor `a` to the corridor end of floor `b` (empty when a === b). Points carry y.
 */
export function stairs(a: number, b: number): [number, number, number][] {
  if (a === b) return [];
  const hub = BUILDING_X0 + LOBBY_W - 0.5;
  const up = (lo: number, hi: number) => {
    const out: [number, number, number][] = [];
    for (let k = lo; k < hi; k++) {
      const lane = k % 2;
      const z = STAIR.lanes[lane];
      const dir = lane === 0 ? 1 : -1;
      const foot = lane === 0 ? STAIR.xa : STAIR.xb;
      const top = lane === 0 ? STAIR.xb : STAIR.xa;
      out.push([foot - dir * 0.7, z, k * FLOOR_H], [foot, z, k * FLOOR_H], [top, z, (k + 1) * FLOOR_H], [top + dir * 0.7, z, (k + 1) * FLOOR_H]);
    }
    return out;
  };
  const flights = a < b ? up(a, b) : up(b, a).reverse();
  return [[hub, 0, a * FLOOR_H], ...flights, [hub, 0, b * FLOOR_H]];
}

export interface Seat {
  /** Room-local seat position (where the chair is). */
  x: number;
  z: number;
  /** Direction the seated agent faces, radians around Y. 0 = facing -Z. */
  yaw: number;
  /** Room-local path from the office door to the seat. Last point is the seat. */
  path: [number, number][];
  isLead: boolean;
}

export interface RoomLayout {
  team: Team;
  /** World-space centre and rotation of the office. */
  x: number;
  z: number;
  yaw: number;
  w: number;
  d: number;
  side: 'north' | 'south';
  /** Local x of the door in the corridor wall. */
  doorX: number;
  podLeft: number;
  podRight: number;
  hasLead: boolean;
  seats: Map<string, Seat>;
  /** Local path from the building entrance to just inside this office's door (y relative to this floor). */
  entry: P[];
  floor: number;
  /** Height of this floor. */
  y: number;
  /** World-space point in the corridor right outside the door. */
  doorWorld: [number, number];
}

export interface Rect {
  x: number;
  z: number;
  w: number;
  d: number;
}

export type AmenityKind = 'kitchen' | 'meeting' | 'lounge' | 'games' | 'booths' | 'factory' | 'warehouse';

export interface Amenity {
  kind: AmenityKind;
  name?: string;
  floor: number;
  y: number;
  rect: Rect;
  side: 'north' | 'south';
}

export interface BuildingLayout {
  /** Outer footprint, world space, centred on the origin. */
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  lobby: Rect;
  corridor: Rect;
  amenities: Amenity[];
  rooms: Map<string, RoomLayout>;
  /** Where people come in (world space, just outside the door). */
  entrance: [number, number];
  /** Changes whenever the building shell has to be rebuilt. */
  key: string;
  /** One single-storey layout per floor, ground first (the top level only). */
  floors: { index: number; name: string; y: number; plan: BuildingLayout }[];
}

/** Remembers seats, leads and which wing each team sits in, so nothing jumps around. */
export class SeatBook {
  private slots = new Map<string, Map<string, number>>();
  private leads = new Map<string, string>();
  readonly wings = new Map<string, 'north' | 'south'>();

  assign(state: WorldState) {
    const byTeam = new Map<string, Agent[]>();
    for (const a of Object.values(state.agents)) {
      if (!byTeam.has(a.team)) byTeam.set(a.team, []);
      byTeam.get(a.team)!.push(a);
    }
    for (const [teamId, map] of this.slots) {
      const present = new Set((byTeam.get(teamId) || []).map((a) => a.id));
      for (const id of map.keys()) if (!present.has(id)) map.delete(id);
      if (!byTeam.has(teamId)) {
        this.slots.delete(teamId);
        this.wings.delete(teamId);
      }
      const lead = this.leads.get(teamId);
      if (lead && !present.has(lead)) this.leads.delete(teamId);
    }
    for (const [teamId, agents] of byTeam) {
      agents.sort((a, b) => a.joinedAt - b.joinedAt || a.id.localeCompare(b.id));
      if (!this.leads.has(teamId)) {
        const lead =
          agents.find((a) => a.role.toLowerCase() === 'lead') ||
          agents.find((a) => !a.parent && agents.some((b) => b.parent === a.id));
        if (lead) this.leads.set(teamId, lead.id);
      }
      let map = this.slots.get(teamId);
      if (!map) this.slots.set(teamId, (map = new Map()));
      const leadId = this.leads.get(teamId);
      for (const a of agents) {
        if (a.id === leadId || map.has(a.id)) continue;
        const used = new Set(map.values());
        let slot = 0;
        while (used.has(slot)) slot++;
        map.set(a.id, slot);
      }
    }
  }

  lead(teamId: string) {
    return this.leads.get(teamId);
  }

  slotsFor(teamId: string) {
    return this.slots.get(teamId) || new Map<string, number>();
  }
}

function officeWidth(podSlots: number, hasLead: boolean) {
  const cols = Math.max(1, Math.ceil(podSlots / 2));
  const need = LEFT_ROOM + (hasLead ? LEAD_SPACE : 0) + cols * DESK_PITCH + RIGHT_ROOM;
  const w = Math.max(9, need);
  return { w, cols, extra: w - need };
}

/** World point (with optional y) into a room's local frame, y relative to the room's floor. */
export function toLocal3(room: { x: number; z: number; yaw: number; y: number }, p: P): P {
  const [lx, lz] = toLocal(room, [p[0], p[1]]);
  return [lx, lz, (p[2] ?? room.y) - room.y];
}

/** Rotate a world-space point into an office's local frame. */
export function toLocal(room: { x: number; z: number; yaw: number }, p: [number, number]): [number, number] {
  const dx = p[0] - room.x;
  const dz = p[1] - room.z;
  const c = Math.cos(room.yaw);
  const s = Math.sin(room.yaw);
  // Inverse of three.js's rotation around Y by yaw.
  return [dx * c - dz * s, dx * s + dz * c];
}

type Draft = Omit<RoomLayout, 'x' | 'z' | 'yaw' | 'entry' | 'doorWorld' | 'floor' | 'y'>;
type HallDef = { kind: AmenityKind; name?: string; w: number; side: 'north' | 'south' };

/** Teams in the world plus the company's fixed departments (which exist even when empty). */
export function allTeams(state: WorldState): Record<string, Team> {
  const out: Record<string, Team> = { ...state.teams };
  COMPANY.departments.forEach((d, i) => {
    const id = slug(d.name);
    const live = state.teams[id];
    out[id] = { ...(live || { id, task: undefined, createdAt: 0 }), name: d.name, hue: d.hue, order: i - 1000 } as Team;
  });
  return out;
}

const deptWing = new Map(COMPANY.departments.map((d) => [slug(d.name), d.wing]));
const deptFloor = new Map(COMPANY.departments.map((d) => [slug(d.name), d.floor]));

export function computeLayout(state: WorldState, book: SeatBook): BuildingLayout {
  book.assign(state);
  const teams = Object.values(allTeams(state)).sort((a, b) => a.order - b.order);
  const count = Math.max(1, COMPANY.floors.length);
  const floorOf = (id: string) => Math.min(count - 1, deptFloor.get(id) ?? (COMPANY.floors.length ? COMPANY.defaultFloor : 0));
  const halls = (f: number): HallDef[] =>
    COMPANY.amenities.length
      ? COMPANY.amenities.filter((a) => (a.floor ?? 0) === f).map((a) => ({ kind: a.kind as AmenityKind, name: a.name, w: a.w, side: a.wing }))
      : [
          { kind: 'meeting', w: MEETING_W, side: 'north' },
          { kind: 'kitchen', w: KITCHEN_W, side: 'north' },
          { kind: 'lounge', w: LOUNGE_W, side: 'south' },
        ];
  const per = (f: number) => teams.filter((t) => floorOf(t.id) === f);
  // Every storey has the same length so the building is one box: measure, then pad to the longest.
  let wingLength = 0;
  for (let f = 0; f < count; f++) wingLength = Math.max(wingLength, computeFloor(per(f), halls(f), book, f, 0).x1 - BUILDING_X0 - LOBBY_W);
  const floors = [...Array(count).keys()].map((f) => computeFloor(per(f), halls(f), book, f, wingLength));
  const g = floors[0];
  return {
    ...g,
    amenities: floors.flatMap((p) => p.amenities),
    rooms: new Map(floors.flatMap((p) => [...p.rooms])),
    key: floors.map((p) => p.key).join('#'),
    floors: floors.map((plan, i) => ({ index: i, name: COMPANY.floors[i] || '', y: i * FLOOR_H, plan })),
  };
}

function computeFloor(teams: Team[], hallDefs: HallDef[], book: SeatBook, floor: number, padTo: number): BuildingLayout {
  const y = floor * FLOOR_H;

  // --- size every office and place it in a wing
  const wing: Record<'north' | 'south', Draft[]> = { north: [], south: [] };
  const wingLen = { north: 0, south: 0 };
  for (const team of teams) {
    const slots = book.slotsFor(team.id);
    const leadId = book.lead(team.id);
    const maxSlot = slots.size ? Math.max(...slots.values()) + 1 : 0;
    // Offices grow four seats at a time, so the building is reshaped rarely.
    const podSlots = Math.max(4, Math.ceil(maxSlot / 4) * 4);
    const { w, cols, extra } = officeWidth(podSlots, Boolean(leadId));
    const d = OFFICE_D;
    let side = book.wings.get(team.id) || deptWing.get(team.id);
    if (!side) {
      side = wingLen.north <= wingLen.south ? 'north' : 'south';
      book.wings.set(team.id, side);
    }
    wingLen[side] += w;

    const podWidth = cols * DESK_PITCH;
    const podLeft = -w / 2 + LEFT_ROOM + extra / 2 + (leadId ? LEAD_SPACE : 0);
    const podRight = podLeft + podWidth;
    const front = d / 2 - 0.9;
    const lane = podRight + 0.85;
    const doorX = Math.min(w / 2 - 0.9, lane);
    const seats = new Map<string, Seat>();

    if (leadId) {
      const lx = podLeft - 1.25;
      seats.set(leadId, {
        x: lx,
        z: 0,
        yaw: -Math.PI / 2,
        isLead: true,
        path: [
          [doorX, front],
          [lx - 0.8, front],
          [lx - 0.8, 0],
          [lx, 0],
        ],
      });
    }
    for (const [agentId, slot] of slots) {
      const col = Math.floor(slot / 2);
      const back = slot % 2 === 0;
      const x = podLeft + DESK_PITCH * (col + 0.5);
      if (back) {
        // Back row faces the corridor; reach it round the end of the pod.
        const behind = -SEAT_Z - 0.75;
        seats.set(agentId, {
          x,
          z: -SEAT_Z,
          yaw: Math.PI,
          isLead: false,
          path: [
            [lane, front],
            [lane, behind],
            [x, behind],
            [x, -SEAT_Z],
          ],
        });
      } else {
        seats.set(agentId, {
          x,
          z: SEAT_Z,
          yaw: 0,
          isLead: false,
          path: [
            [doorX, front],
            [x, front],
            [x, SEAT_Z],
          ],
        });
      }
    }
    wing[side].push({ team, w, d, side, doorX, podLeft, podRight, hasLead: Boolean(leadId), seats });
  }

  // --- amenities close each wing, then pad the shorter wing so the building is a box
  const amenities: HallDef[] = hallDefs.map((a) => ({ ...a }));
  const sum = (side: 'north' | 'south') => amenities.filter((a) => a.side === side).reduce((n, a) => n + a.w, 0);
  const lenN = wingLen.north + sum('north');
  const lenS = wingLen.south + sum('south');
  const wingLength = Math.max(lenN, lenS, padTo, 9);
  const pad = (gap: number): AmenityKind => (gap > 5.5 ? 'games' : 'booths');
  // Padding sits right after the rooms so the named halls keep the far ends.
  const padAt = (side: 'north' | 'south') => amenities.findIndex((a) => a.side === side);
  for (const [side, len] of [['south', lenS], ['north', lenN]] as const) {
    const gap = wingLength - len;
    if (gap > 0.01) {
      const at = padAt(side);
      amenities.splice(at < 0 ? amenities.length : at, 0, { kind: pad(gap), w: gap, side });
    }
  }

  const length = LOBBY_W + wingLength;
  const depth = CORRIDOR + OFFICE_D * 2;
  // The west end is fixed so the building grows east without moving what exists.
  const x0 = BUILDING_X0;
  const z0 = -depth / 2;
  const wingZ = { north: -(CORRIDOR / 2 + OFFICE_D / 2), south: CORRIDOR / 2 + OFFICE_D / 2 };
  const entrance: [number, number] = [x0 - 2.2, 0];
  const corridorStart: [number, number] = [x0 + LOBBY_W - 0.5, 0];

  const rooms = new Map<string, RoomLayout>();
  const placedAmenities: Amenity[] = [];
  for (const side of ['north', 'south'] as const) {
    let x = x0 + LOBBY_W;
    for (const dft of wing[side]) {
      const cx = x + dft.w / 2;
      const yaw = side === 'north' ? 0 : Math.PI;
      const pos = { x: cx, z: wingZ[side], yaw };
      // From the street, through the lobby, down the corridor to this door.
      const doorWorldX = cx + (side === 'north' ? dft.doorX : -dft.doorX);
      // Upper floors: through the lobby to the stair core, up, then along this floor's corridor.
      const entryWorld: P[] =
        floor === 0
          ? [entrance, [x0 + 1.5, 0], corridorStart, [doorWorldX, 0]]
          : [[...entrance, 0], [x0 + 1.5, 0, 0], ...stairs(0, floor).slice(1), [doorWorldX, 0, y]];
      const frame = { ...pos, y };
      const entry = entryWorld.map((p) => toLocal3(frame, p.length === 2 ? [p[0], p[1], y] : p));
      entry.push([dft.doorX, dft.d / 2 + 0.3]);
      rooms.set(dft.team.id, { ...dft, x: cx, z: wingZ[side], yaw, entry, doorWorld: [doorWorldX, 0], floor, y });
      x += dft.w;
    }
    for (const a of amenities.filter((a) => a.side === side)) {
      placedAmenities.push({ kind: a.kind, name: a.name, floor, y, side, rect: { x: x + a.w / 2, z: wingZ[side], w: a.w, d: OFFICE_D } });
      x += a.w;
    }
  }

  const key = [
    length.toFixed(2),
    ...[...rooms.values()].map((r) => `${r.team.id}:${r.side}:${r.x.toFixed(2)}:${r.w.toFixed(2)}:${r.doorX.toFixed(2)}`),
  ].join('|');

  return {
    x0,
    x1: x0 + length,
    z0,
    z1: z0 + depth,
    lobby: { x: x0 + LOBBY_W / 2, z: 0, w: LOBBY_W, d: depth },
    corridor: { x: x0 + LOBBY_W + wingLength / 2, z: 0, w: wingLength, d: CORRIDOR },
    amenities: placedAmenities,
    rooms,
    entrance,
    key,
    floors: [],
  };
}
