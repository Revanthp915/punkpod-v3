import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LEARNING_PATH_OPTIONS,
  childrenOf,
  descendantNodes,
  fallbackTaxonomy,
  filterLearningNodes,
  nodePathLabel,
  profileDisplay,
} from '../src/learning.js';

const nodes = fallbackTaxonomy();

test('learning paths expose progressive families instead of one giant selector', () => {
  assert.ok(LEARNING_PATH_OPTIONS.some((option) => option.id === 'school'));
  assert.ok(LEARNING_PATH_OPTIONS.some((option) => option.id === 'competitive'));
  assert.ok(LEARNING_PATH_OPTIONS.some((option) => option.id === 'research'));
});

test('taxonomy search matches aliases and keeps similar contexts distinguishable', () => {
  const results = filterLearningNodes(nodes, 'pediatric');
  assert.ok(results.some((node) => node.id === 'pediatrics-mbbs-subject'));
  assert.ok(results.some((node) => node.id === 'pediatrics-postgraduate-specialty'));
  assert.ok(results.some((node) => node.id === 'pediatric-preventive-dentistry'));
});

test('taxonomy hierarchy supports children, descendants and readable paths', () => {
  assert.ok(childrenOf(nodes, 'engineering-technology').some((node) => node.id === 'bachelor-technology'));
  assert.ok(descendantNodes(nodes, 'dentistry-oral-health').some((node) => node.id === 'pediatric-preventive-dentistry'));
  assert.match(nodePathLabel(nodes.find((node) => node.id === 'pediatric-preventive-dentistry')), /Dentistry and oral health/);
});

test('profile summaries combine saved learning context without overwriting session state', () => {
  const profile = {
    pathway: nodes.find((node) => node.id === 'engineering-technology'),
    programme: nodes.find((node) => node.id === 'bachelor-technology'),
    stage: null,
    specialisation: nodes.find((node) => node.id === 'computer-science-engineering'),
    primarySubject: nodes.find((node) => node.id === 'python'),
  };
  assert.match(profileDisplay(profile), /B\.Tech/);
  assert.match(profileDisplay(profile), /Python/);
});
