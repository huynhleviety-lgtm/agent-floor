import test from 'node:test';
import assert from 'node:assert/strict';
import { COMPANY, departmentFor, visitFor } from '../shared/company.js';
import { fromClaude } from '../adapters/claude.mjs';

test('every mapped agent sits in a department that exists', () => {
  const names = new Set(COMPANY.departments.map((d) => d.name));
  for (const [agent, dept] of Object.entries(COMPANY.agentTeams)) assert.ok(names.has(dept), `${agent} -> ${dept}`);
});

test('activities send agents to the right hall', () => {
  assert.equal(visitFor('Walking the factory line to check WO260412'), 'factory');
  assert.equal(visitFor('Chairing the weekly meeting in the boardroom'), 'meeting');
  assert.equal(visitFor('Stock count of M004 white oak in the warehouse'), 'warehouse');
  assert.equal(visitFor('Editing cart.ts'), null);
});

test('Claude subagents join their department, the session keeps its own room', () => {
  const evs = fromClaude({ hook_event_name: 'PreToolUse', session_id: 's1', cwd: '/x/company-manager', tool_name: 'Agent', tool_use_id: 't1', tool_input: { subagent_type: 'finance-agent', description: 'Credit check' } });
  const join = evs.find((e) => e.type === 'join');
  assert.equal(join.team, 'Finance');
  assert.equal(evs[0].team, 'company-manager');
  const inside = fromClaude({ hook_event_name: 'PreToolUse', session_id: 's1', cwd: '/x/company-manager', agent_id: 'a1', agent_type: 'finance-agent', tool_name: 'Read', tool_input: { file_path: 'x.md' } });
  assert.equal(inside[0].team, departmentFor('finance-agent'));
  const other = fromClaude({ hook_event_name: 'PreToolUse', session_id: 's1', cwd: '/x/app', tool_name: 'Agent', tool_use_id: 't2', tool_input: { subagent_type: 'code-reviewer' } });
  assert.equal(other.find((e) => e.type === 'join').team, 'app');
});

test('every department and hall is on a floor that exists', () => {
  const n = COMPANY.floors.length;
  for (const d of [...COMPANY.departments, ...COMPANY.amenities]) assert.ok(d.floor >= 0 && d.floor < n, `${d.name} on floor ${d.floor}`);
  assert.ok(COMPANY.defaultFloor >= 0 && COMPANY.defaultFloor < n);
});
