import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { buildApp } from '../src/server.js';
import { createDatabase } from '../src/db.js';

async function withApp(run: (app: ReturnType<typeof buildApp>) => Promise<void>) {
  const directory = mkdtempSync(join(tmpdir(), 'punkpod-learning-'));
  const app = buildApp(createDatabase(join(directory, 'learning.sqlite')));
  try {
    await run(app);
  } finally {
    await app.close();
    rmSync(directory, { recursive: true, force: true });
  }
}

const headers = (userId: string) => ({ 'x-user-id': userId, 'x-demo-auth': 'true' });

test('taxonomy is searchable, hierarchical, sourced, and keeps similar contexts distinct', async () => {
  await withApp(async app => {
    const roots = await app.inject({ method: 'GET', url: '/api/v1/taxonomy?q=medicine' });
    assert.equal(roots.statusCode, 200);
    assert.ok(roots.json().nodes.some((node: { slug: string }) => node.slug === 'medicine-medical-education'));

    const pediatrics = await app.inject({ method: 'GET', url: '/api/v1/taxonomy?q=pediatric' });
    assert.equal(pediatrics.statusCode, 200);
    const names = pediatrics.json().nodes.map((node: { displayName: string }) => node.displayName);
    assert.ok(names.includes('Pediatrics — MBBS subject'));
    assert.ok(names.includes('Pediatrics — postgraduate specialty'));
    assert.ok(names.includes('Pediatric and Preventive Dentistry'));

    const dental = await app.inject({ method: 'GET', url: '/api/v1/taxonomy/pediatric-preventive-dentistry' });
    assert.equal(dental.statusCode, 200);
    assert.equal(dental.json().node.path[0].slug, 'dentistry-oral-health');
    assert.equal(dental.json().node.verificationStatus, 'official-source-reference');

    const gate = await app.inject({ method: 'GET', url: '/api/v1/taxonomy/gate-2026' });
    assert.equal(gate.statusCode, 200);
    assert.ok(gate.json().curriculumVersions.some((version: { versionName: string }) => version.versionName.includes('2026')));

    const unauthenticatedRequest = await app.inject({ method: 'POST', url: '/api/v1/taxonomy/requests', payload: { requestedName: 'Missing course' } });
    assert.equal(unauthenticatedRequest.statusCode, 401);
  });
});

test('learning profiles persist, are account-owned, and support multiple defaults', async () => {
  await withApp(async app => {
    const created = await app.inject({
      method: 'POST',
      url: '/api/v1/learning-profiles',
      headers: headers('student-a'),
      payload: {
        profileName: 'B.Tech focus',
        pathwayNodeId: 'engineering-technology',
        programmeNodeId: 'bachelor-technology',
        stageNodeId: 'engineering-year-2',
        primarySubjectId: 'python',
        interestNodeIds: ['operating-systems', 'data-structures'],
        languagePreferences: ['English', 'Telugu'],
        studyStyle: 'discussion',
        sessionGoal: 'revision',
      },
    });
    assert.equal(created.statusCode, 201);
    const first = created.json();
    assert.equal(first.isDefault, true);
    assert.equal(first.primarySubject.id, 'python');
    assert.deepEqual(first.languagePreferences, ['English', 'Telugu']);
    assert.equal(first.interests.length, 2);

    const second = await app.inject({
      method: 'POST',
      url: '/api/v1/learning-profiles',
      headers: headers('student-a'),
      payload: {
        profileName: 'GATE practice',
        pathwayNodeId: 'competitive-entrance-recruitment-examinations',
        programmeNodeId: 'gate-2026',
        primarySubjectId: 'gate-2026-cs',
        languagePreferences: ['English'],
        studyStyle: 'exam-practice',
        sessionGoal: 'exam practice',
      },
    });
    assert.equal(second.statusCode, 201);
    assert.equal(second.json().isDefault, false);

    const listed = await app.inject({ method: 'GET', url: '/api/v1/learning-profiles', headers: headers('student-a') });
    assert.equal(listed.statusCode, 200);
    assert.equal(listed.json().profiles.length, 2);
    assert.equal(listed.json().onboardingComplete, true);

    const foreign = await app.inject({ method: 'GET', url: `/api/v1/learning-profiles/${first.id}`, headers: headers('student-b') });
    assert.equal(foreign.statusCode, 404);

    const setDefault = await app.inject({ method: 'POST', url: `/api/v1/learning-profiles/${second.json().id}/default`, headers: headers('student-a') });
    assert.equal(setDefault.statusCode, 200);
    const afterDefault = await app.inject({ method: 'GET', url: '/api/v1/learning-profiles', headers: headers('student-a') });
    assert.equal(afterDefault.json().defaultProfileId, second.json().id);
  });
});

test('matching uses saved context and session-only subjects without overwriting the profile', async () => {
  await withApp(async app => {
    const createProfile = (userId: string) => app.inject({
      method: 'POST',
      url: '/api/v1/learning-profiles',
      headers: headers(userId),
      payload: {
        profileName: 'Technology learner',
        pathwayNodeId: 'computer-science-it-digital-skills',
        programmeNodeId: 'backend-development',
        primarySubjectId: 'python',
        languagePreferences: ['English'],
        studyStyle: 'quiet-co-study',
        sessionGoal: 'quiet co-study',
      },
    });
    const firstProfile = await createProfile('match-a');
    const secondProfile = await createProfile('match-b');
    const first = await app.inject({
      method: 'POST',
      url: '/api/v1/matching',
      headers: headers('match-a'),
      payload: { profileId: firstProfile.json().id, sessionSubjectId: 'operating-systems', mode: 'Preferred match' },
    });
    assert.equal(first.statusCode, 201);
    assert.equal(first.json().primarySubjectId, 'operating-systems');
    assert.equal(first.json().subject.displayName, 'Operating systems');

    const second = await app.inject({
      method: 'POST',
      url: '/api/v1/matching',
      headers: headers('match-b'),
      payload: { profileId: secondProfile.json().id, sessionSubjectId: 'operating-systems', mode: 'Preferred match' },
    });
    assert.equal(second.statusCode, 200);
    assert.equal(second.json().id, first.json().id);
    assert.equal(second.json().memberCount, 2);

    const profiles = await app.inject({ method: 'GET', url: '/api/v1/learning-profiles', headers: headers('match-a') });
    assert.equal(profiles.json().profiles[0].primarySubject.id, 'python');

    const alternate = await app.inject({
      method: 'POST',
      url: '/api/v1/learning-session-contexts',
      headers: headers('match-a'),
      payload: { profileId: firstProfile.json().id, sessionSubjectId: 'mathematics', sessionGoal: 'exam practice' },
    });
    assert.equal(alternate.statusCode, 201);
    assert.equal(alternate.json().subject.id, 'mathematics');
    assert.equal(alternate.json().profileId, firstProfile.json().id);
  });
});
