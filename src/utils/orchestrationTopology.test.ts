import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ORCHESTRATION_EDGES,
  ORCHESTRATION_NODES,
  SIMULATION_SCENARIOS,
  getConnectedEdgesForNode,
  getNodeById,
  getScenarioById,
} from './orchestrationTopology.ts';

test('orchestrationTopology: contains Core Orchestrator and 8 specialist nodes', () => {
  assert.equal(ORCHESTRATION_NODES.length, 9);
  const core = getNodeById('kestrel-core');
  assert.ok(core);
  assert.equal(core.category, 'core');
  assert.equal(core.code, 'CORE-00');
  assert.ok(core.capabilities.length >= 3);
  assert.ok(core.permissions.includes('EXECUTE'));
});

test('orchestrationTopology: all edges reference existing nodes', () => {
  const nodeIds = new Set(ORCHESTRATION_NODES.map((n) => n.id));
  assert.ok(ORCHESTRATION_EDGES.length >= 8);
  for (const edge of ORCHESTRATION_EDGES) {
    assert.ok(nodeIds.has(edge.source), `Source node ${edge.source} must exist`);
    assert.ok(nodeIds.has(edge.target), `Target node ${edge.target} must exist`);
    assert.ok(edge.label.trim().length > 0);
  }
});

test('orchestrationTopology: getConnectedEdgesForNode returns incident edges', () => {
  const coreEdges = getConnectedEdgesForNode('kestrel-core');
  assert.ok(coreEdges.length >= 8);
  const routerEdges = getConnectedEdgesForNode('intent-router');
  assert.ok(routerEdges.length >= 2);
});

test('orchestrationTopology: simulation scenarios have valid steps and nodes', () => {
  assert.ok(SIMULATION_SCENARIOS.length >= 3);
  const nodeIds = new Set(ORCHESTRATION_NODES.map((n) => n.id));
  const edgeIds = new Set(ORCHESTRATION_EDGES.map((e) => e.id));

  for (const scenario of SIMULATION_SCENARIOS) {
    assert.ok(scenario.prompt.length > 0);
    assert.ok(scenario.steps.length >= 3);
    for (const nodeId of scenario.activeNodeIds) {
      assert.ok(nodeIds.has(nodeId), `Scenario activeNodeId ${nodeId} must exist`);
    }
    for (const edgeId of scenario.activeEdgeIds) {
      assert.ok(edgeIds.has(edgeId), `Scenario activeEdgeId ${edgeId} must exist`);
    }
    for (const step of scenario.steps) {
      assert.ok(nodeIds.has(step.nodeId), `Step node ${step.nodeId} must exist`);
      assert.ok(step.action.length > 0);
      assert.ok(step.detail.length > 0);
    }
  }

  const astroScenario = getScenarioById('astronomy-site');
  assert.ok(astroScenario);
  assert.equal(astroScenario.title, 'Domain-Aware Website Generation');
});
