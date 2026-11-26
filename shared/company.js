// The company this floor represents. Shared by the browser (building, rooms, visits)
// and the Node adapters (which department a subagent sits in). Plain ESM, no dependencies.
// To model another company, edit this file only; an empty `departments` list gives the
// original Agent Floor behaviour (one room per project, rooms come and go).

export const COMPANY = {
  name: 'VietWood International',
  short: 'VWI',
  title: 'VWI Headquarters',
  tagline: 'Crafted in Vietnam. Trusted worldwide.',
  // Storeys from the ground up. Every department and hall names its floor (index into this list).
  floors: ['Warehouse & Logistics', 'Factory', 'Offices', 'Executive'],
  // Teams the company does not know (other projects) go to this floor.
  defaultFloor: 2,
  // Rooms that always exist, in corridor order per floor and wing (west to east). hue is the team colour (degrees).
  departments: [
    { name: 'Warehouse Office', floor: 0, wing: 'north', hue: 36, decor: 'warehouse' },
    { name: 'Production Management', floor: 1, wing: 'north', hue: 8, decor: 'production' },
    { name: 'Sales', floor: 2, wing: 'north', hue: 28, decor: 'sales' },
    { name: 'Finance', floor: 2, wing: 'north', hue: 48, decor: 'finance' },
    { name: 'Procurement', floor: 2, wing: 'north', hue: 96, decor: 'procurement' },
    { name: 'Human Resources', floor: 2, wing: 'north', hue: 340, decor: 'hr' },
    { name: 'Design & Engineering', floor: 2, wing: 'south', hue: 262, decor: 'design' },
    { name: 'Export & Logistics', floor: 2, wing: 'south', hue: 212, decor: 'export' },
    { name: 'Quality Control', floor: 2, wing: 'south', hue: 188, decor: 'quality' },
    { name: 'CEO Office', floor: 3, wing: 'north', hue: 150, decor: 'executive' },
    { name: 'Command Center', floor: 3, wing: 'north', hue: 205, decor: 'command' },
  ],
  // Shared halls that close each wing (kinds: meeting kitchen lounge games booths factory warehouse).
  amenities: [
    { kind: 'lounge', name: 'Employee Lounge', floor: 0, wing: 'north', w: 10 },
    { kind: 'warehouse', name: 'Warehouse', floor: 0, wing: 'south', w: 30 },
    { kind: 'factory', name: 'Factory Floor', floor: 1, wing: 'south', w: 34 },
    { kind: 'meeting', name: 'Boardroom', floor: 3, wing: 'south', w: 12 },
  ],
  // Claude Code subagent type (or role) -> department. The session itself uses AGENT_FLOOR_TEAM.
  agentTeams: {
    'ceo-copilot': 'CEO Office',
    orchestrator: 'Command Center',
    'it-governance-agent': 'Command Center',
    'sales-agent': 'Sales',
    'finance-agent': 'Finance',
    'procurement-agent': 'Procurement',
    'hr-agent': 'Human Resources',
    'admin-agent': 'Human Resources',
    'design-engineering-agent': 'Design & Engineering',
    'production-planning-agent': 'Production Management',
    'quality-agent': 'Quality Control',
    'export-logistics-agent': 'Export & Logistics',
    'warehouse-agent': 'Warehouse Office',
  },
  // While an agent's current activity matches, it walks to that hall; it returns when it no longer does.
  visits: [
    { to: 'meeting', match: 'meeting|boardroom|briefing|align with|consolidat|decision memo|review with' },
    { to: 'factory', match: 'factory|production line|workshop|shop floor|assembly|wood processing|inspection|fqc|iqc|machine' },
    { to: 'warehouse', match: 'warehouse|stock count|physical count|inventory check|loading plan|container loading|pallet' },
  ],
};

/** Department name for a subagent type or role, if the company maps it. */
export function departmentFor(typeOrRole) {
  return typeOrRole ? COMPANY.agentTeams[typeOrRole] : undefined;
}

/** Which hall an activity line sends an agent to, or null. */
export function visitFor(activity) {
  if (!activity) return null;
  for (const v of COMPANY.visits) if (new RegExp(v.match, 'i').test(activity)) return v.to;
  return null;
}
