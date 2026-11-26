// A believable, endless stream of activity at VietWood International (VWI). Used by
// `agent-floor demo` and by the web app when no server is reachable (for example the hosted demo).
// Activities mentioning the boardroom, factory or warehouse send agents walking there (shared/company.js).

const dept = (agent, name, role, team) => ({ agent, name, role, team, source: 'claude-code', parent: 'orchestrator' });
const TEAMS = [
  {
    team: 'Command Center',
    task: 'R-0001: export contract for Nordhaus Living',
    members: [
      { agent: 'orchestrator', name: 'Orchestrator', role: 'Lead', source: 'claude-code' },
      dept('it', 'IT & Governance', 'IT', 'Command Center'),
    ],
  },
  { team: 'CEO Office', task: 'Weekly executive briefing', members: [dept('ceo', 'CEO Copilot', 'CEO', 'CEO Office')] },
  { team: 'Sales', task: 'Contract VWI-SC-2026-0001', members: [dept('sales', 'Sales Agent', 'Sales', 'Sales')] },
  { team: 'Finance', task: 'Credit limit for C019', members: [dept('finance', 'Finance Agent', 'Finance', 'Finance')] },
  { team: 'Procurement', task: 'White-oak PO to S003', members: [dept('procurement', 'Procurement Agent', 'Procurement', 'Procurement')] },
  { team: 'Human Resources', task: 'November HR report', members: [dept('hr', 'HR Agent', 'HR', 'Human Resources')] },
  { team: 'Design & Engineering', task: 'Highland EU product review', members: [dept('design', 'Design & Eng. Agent', 'Design', 'Design & Engineering')] },
  { team: 'Production Management', task: 'Line A slot for March 2027', members: [dept('production', 'Production Agent', 'Production', 'Production Management')] },
  { team: 'Quality Control', task: 'EU test plan and AQL', members: [dept('quality', 'Quality Agent', 'Quality', 'Quality Control')] },
  { team: 'Export & Logistics', task: 'Documents for SH260182', members: [dept('export', 'Export Agent', 'Export', 'Export & Logistics')] },
  { team: 'Warehouse Office', task: 'Oak stock reconciliation', members: [dept('warehouse', 'Warehouse Agent', 'Warehouse', 'Warehouse Office')] },
];

const WORK = {
  Lead: [['TodoWrite', 'Routing WF-01 to five departments'], ['Read', 'Reading workflows/WF-01'], ['Write', 'Writing the R-0001 summary'], ['Agent', 'Briefing the departments in the boardroom']],
  IT: [['Bash', 'Running the data-quality audit'], ['Read', 'Reading the agent permissions matrix']],
  CEO: [['Read', 'Reading the decision memo'], ['Write', 'Chairing the weekly meeting in the boardroom'], ['Read', 'Reviewing KPIs vs the 2026 plan']],
  Sales: [['Write', 'Drafting contract VWI-SC-2026-0001'], ['Bash', 'Checking margin against the 18% rule'], ['Read', 'Customer meeting prep in the boardroom'], ['WebSearch', 'Checking EUDR application dates']],
  Finance: [['Bash', 'Querying AR aging over 30 days'], ['Write', 'Drafting the credit proposal for C019'], ['Read', 'Reading the FX rate for USD/VND']],
  Procurement: [['Bash', 'Exploding the Highland BOM'], ['Write', 'Drafting the white-oak PO'], ['Read', 'Checking oak stock in the warehouse']],
  HR: [['Bash', 'Checking overtime against the 40 h cap'], ['Write', 'Writing the HR monthly report'], ['Read', 'Reviewing headcount on the factory floor']],
  Design: [['Read', 'Reviewing BOM VW-HI014'], ['Write', 'Drafting the anti-tip ECN'], ['Read', 'Checking the dresser prototype at assembly']],
  Production: [['Bash', 'Loading Line A for March'], ['Read', 'Walking the factory line to check WO260412'], ['Write', 'Rescheduling around machine MC14']],
  Quality: [['Write', 'Writing the EU test plan'], ['Read', 'FQC inspection on the assembly line'], ['Bash', 'Pareto of finish defects']],
  Export: [['Write', 'Drafting the shipping advice'], ['Read', 'Checking the EUR.1 requirements'], ['Read', 'Container loading plan in the warehouse']],
  Warehouse: [['Bash', 'Stock count of M004 white oak in the warehouse'], ['Write', 'Updating the stock snapshot'], ['Read', 'Planning pallet space for finished goods']],
  Explorer: [['Grep', 'Searching sales orders for C013'], ['Read', 'Reading the customer master']],
};

const CHAT = {
  Lead: ['Sales, draft the contract once Finance signs off', 'Production, can we make a March ETD?', 'Quality, what tests does Germany need?', 'Good. Consolidating for the CEO.'],
  IT: ['Data check done, two delay_days rows look wrong', 'All agent writes stayed in workspace/'],
  CEO: ['Go with conditions. Oak PO only after the deposit.', 'What is our exposure to C013?', 'Keep the 18% margin.'],
  Sales: ['Draft v1 is in outputs/SAL', 'Buyer wants FCA instead of FOB', 'Margin is 28% at list'],
  Finance: ['Credit limit USD 130k proposed', 'Deposit must land before the oak PO', 'C013 is over its limit'],
  Procurement: ['S003 is the only oak source', 'Oak PO needs GD approval', 'Lead time is 45 days'],
  HR: ['Tết shutdown is 6 Feb', 'Workshop A is near the OT cap', 'Hiring 15 workers for Q1'],
  Design: ['Dresser needs an anti-tip kit for the EU', 'US Queen vs EU 160x200?'],
  Production: ['Line A has room in March', 'MC14 needs repair over Tết'],
  Quality: ['EN 14749 test needed for the dresser', 'Highland rework rate is 20%'],
  Export: ['EUR.1 per shipment for Germany', 'Booking needs 14 days'],
  Warehouse: ['Oak stock looks overstated', 'Shipping lane 3 is free Friday'],
  Explorer: ['Found 14 open orders', 'Report ready'],
};

const THINK = ['Checking the Delegation of Authority', 'Comparing two delivery dates', 'Reading the market rules for Germany', 'Weighing cost against the deadline', 'Planning the next step'];

function pick(list, rand) {
  return list[Math.floor(rand() * list.length)];
}

function mulberry32(seed) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const EXTRA_TEAMS = ['Sales', 'Finance', 'Procurement', 'Human Resources', 'Quality Control', 'Export & Logistics'];
const EXTRA_ROLES = ['Sales', 'Finance', 'Procurement', 'HR', 'Quality', 'Export'];
const EXTRA_NAMES = ['Orbit', 'Quartz', 'Ember', 'Nimbus', 'Sable', 'Juniper', 'Flint', 'Mosaic', 'Harbor', 'Vesper', 'Cobalt', 'Lumen', 'Tundra', 'Kestrel', 'Onyx', 'Fable', 'Rune', 'Sorrel'];

/**
 * @param {number} [seed]
 * @param {{ agents?: number }} [opts] agents: total agents to reach (stress testing)
 */
export function createScript(seed = Date.now(), opts = {}) {
  const rand = mulberry32(seed);
  const queue = [];
  const all = [];
  const teams = TEAMS.map((t) => ({ ...t, members: [...t.members] }));
  // Stress mode: add generated teams of 4 to 8 agents until we reach the target.
  let count = teams.reduce((n, t) => n + t.members.length, 0);
  for (let i = 0; count < (opts.agents || 0); i++) {
    const team = EXTRA_TEAMS[i % EXTRA_TEAMS.length] + (i >= EXTRA_TEAMS.length ? ` ${Math.floor(i / EXTRA_TEAMS.length) + 1}` : '');
    const size = Math.min(4 + Math.floor(rand() * 5), opts.agents - count);
    const lead = `lead-${i}`;
    const members = [{ agent: lead, name: EXTRA_NAMES[i % EXTRA_NAMES.length], role: 'Lead', source: ['claude-code', 'codex', 'cursor'][i % 3] }];
    for (let m = 1; m < size; m++)
      members.push({ agent: `a-${i}-${m}`, name: EXTRA_NAMES[(i * 3 + m) % EXTRA_NAMES.length], role: EXTRA_ROLES[(i + m) % EXTRA_ROLES.length], source: members[0].source, parent: lead });
    teams.push({ team, task: `Ship ${team.toLowerCase()} v2`, members });
    count += size;
  }

  // Arrivals: leads first, then their crew walks in one by one.
  for (const t of teams) {
    const [lead, ...crew] = t.members;
    const leadEv = { ...lead, team: t.team };
    all.push(leadEv);
    queue.push({ wait: opts.agents ? 150 : 700, events: [{ type: 'join', ...leadEv, status: 'thinking', activity: 'Reading the brief' }] });
    queue.push({ wait: 500, events: [{ type: 'task', agent: lead.agent, team: t.team, task: t.task }] });
    for (const m of crew) {
      const ev = { ...m, team: t.team };
      all.push(ev);
      queue.push({ wait: opts.agents ? 150 : 900, events: [{ type: 'join', ...ev, status: 'thinking', activity: 'Getting briefed', text: pick(CHAT.Lead, rand) }] });
    }
  }

  let helper = null;
  let tick = 0;

  function randomStep() {
    tick++;
    const a = pick(all, rand);
    const r = rand();

    // Now and then a lead spawns a short-lived helper.
    if (!helper && tick % 23 === 0) {
      const lead = all.find((x) => x.role === 'Lead' && x.team === a.team) || all[0];
      helper = { agent: `${lead.agent}-explorer-${tick}`, name: 'Explorer', role: 'Explorer', source: lead.source, team: lead.team, parent: lead.agent, left: 6 };
      return { wait: 900, events: [{ type: 'join', ...helper, status: 'thinking', activity: 'Looking up customer history', text: 'Find every open order for C013' }] };
    }
    if (helper && rand() < 0.35) {
      helper.left--;
      if (helper.left <= 0) {
        const h = helper;
        helper = null;
        return {
          wait: 1200,
          events: [
            { type: 'message', agent: h.agent, to: h.parent, text: 'Report ready', status: 'done' },
            { type: 'status', agent: h.agent, status: 'done', activity: 'Handed back results' },
          ],
        };
      }
      const [tool, activity] = pick(WORK.Explorer, rand);
      return { wait: 700, events: [{ type: 'tool', agent: helper.agent, tool, activity }] };
    }

    if (r < 0.5) {
      const [tool, activity] = pick(WORK[a.role] || WORK.Lead, rand);
      return { wait: 600 + rand() * 900, events: [{ type: 'tool', agent: a.agent, tool, activity }] };
    }
    if (r < 0.72) {
      const mates = all.filter((x) => x.team === a.team && x.agent !== a.agent);
      // One in six messages crosses team lines.
      const pool = rand() < 0.17 ? all.filter((x) => x.team !== a.team) : mates;
      if (!pool.length) return randomStep();
      const to = pick(pool, rand);
      return { wait: 1300, events: [{ type: 'message', agent: a.agent, to: to.agent, text: pick(CHAT[a.role] || CHAT.Lead, rand), status: 'thinking' }] };
    }
    if (r < 0.88) {
      return { wait: 700, events: [{ type: 'status', agent: a.agent, status: 'thinking', activity: pick(THINK, rand) }] };
    }
    if (r < 0.93) {
      return { wait: 1600, events: [{ type: 'status', agent: a.agent, status: 'waiting', activity: 'Waiting for approval under the DoA' }] };
    }
    if (r < 0.96) {
      return { wait: 900, events: [{ type: 'status', agent: a.agent, status: 'done', activity: 'Task done, output saved' }] };
    }
    return { wait: 900, events: [{ type: 'status', agent: a.agent, status: 'idle', activity: 'Waiting on a teammate' }] };
  }

  const speed = opts.agents ? Math.max(0.15, 12 / opts.agents) : 1;
  return {
    next() {
      if (queue.length) return queue.shift();
      const step = randomStep();
      return { ...step, wait: step.wait * speed };
    },
  };
}
