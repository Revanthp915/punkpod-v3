import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildApp } from '../src/server.js';
import { createDatabase } from '../src/db.js';

async function withApp(run: (app: ReturnType<typeof buildApp>) => Promise<void>) {
  const directory = mkdtempSync(join(tmpdir(), 'punkpod-'));
  const app = buildApp(createDatabase(join(directory, 'test.sqlite')));
  try {
    await run(app);
  } finally {
    await app.close();
    rmSync(directory, { recursive: true, force: true });
  }
}

const headers = (userId: string) => ({ 'x-user-id': userId, 'x-demo-auth': 'true' });

test('pods can be reopened from the list and joined with an invite code', async () => {
  await withApp(async app => {
    const created = await app.inject({ method: 'POST', url: '/api/v1/matching', headers: headers('member-1'), payload: { mode: 'Random pod', language: 'English', learningPath: 'Computer Science & AI' } });
    assert.equal(created.statusCode, 201);
    const pod = created.json();

    const mine = await app.inject({ method: 'GET', url: '/api/v1/pods', headers: headers('member-1') });
    assert.equal(mine.statusCode, 200);
    assert.equal(mine.json().length, 1);
    assert.equal(mine.json()[0].id, pod.id);
    assert.equal(mine.json()[0].invitationCode, pod.invitationCode);

    const wrongCode = await app.inject({ method: 'POST', url: '/api/v1/pods/join', headers: headers('member-2'), payload: { invitationCode: 'NOPE0000' } });
    assert.equal(wrongCode.statusCode, 404);

    const joined = await app.inject({ method: 'POST', url: '/api/v1/pods/join', headers: headers('member-2'), payload: { invitationCode: pod.invitationCode.toLowerCase() } });
    assert.equal(joined.statusCode, 201);
    assert.equal(joined.json().id, pod.id);
    assert.equal(joined.json().memberCount, 2);
    assert.deepEqual(joined.json().members.map((member: { id: string }) => member.id).sort(), ['member-1', 'member-2']);

    const again = await app.inject({ method: 'POST', url: '/api/v1/pods/join', headers: headers('member-2'), payload: { invitationCode: pod.invitationCode } });
    assert.equal(again.statusCode, 200);
    assert.equal(again.json().memberCount, 2);
  });
});

test('invite join rejects a full pod', async () => {
  await withApp(async app => {
    const created = await app.inject({ method: 'POST', url: '/api/v1/matching', headers: headers('member-1'), payload: { mode: 'One-to-one', language: 'English', learningPath: 'Computer Science & AI' } });
    const pod = created.json();
    assert.equal(pod.capacity, 2);
    const joined = await app.inject({ method: 'POST', url: '/api/v1/pods/join', headers: headers('member-2'), payload: { invitationCode: pod.invitationCode } });
    assert.equal(joined.statusCode, 201);
    const third = await app.inject({ method: 'POST', url: '/api/v1/pods/join', headers: headers('member-3'), payload: { invitationCode: pod.invitationCode } });
    assert.equal(third.statusCode, 409);
    assert.equal(third.json().error, 'pod is full');
  });
});

test('friends accept each other and can chat privately', async () => {
  await withApp(async app => {
    const sent = await app.inject({ method: 'POST', url: '/api/v1/friends/invitations', headers: headers('user-a'), payload: { toUserId: 'user-b' } });
    assert.equal(sent.statusCode, 201);
    const invitation = sent.json();

    const duplicate = await app.inject({ method: 'POST', url: '/api/v1/friends/invitations', headers: headers('user-a'), payload: { toUserId: 'user-b' } });
    assert.equal(duplicate.statusCode, 200);
    assert.equal(duplicate.json().existing, true);

    const overviewB = await app.inject({ method: 'GET', url: '/api/v1/friends/overview', headers: headers('user-b') });
    assert.equal(overviewB.statusCode, 200);
    assert.equal(overviewB.json().incoming.length, 1);
    assert.equal(overviewB.json().incoming[0].invitationId, invitation.id);

    const blockedChat = await app.inject({ method: 'GET', url: '/api/v1/friends/user-a/messages', headers: headers('user-b') });
    assert.equal(blockedChat.statusCode, 403);

    const accepted = await app.inject({ method: 'PATCH', url: `/api/v1/friends/invitations/${invitation.id}`, headers: headers('user-b'), payload: { status: 'accepted' } });
    assert.equal(accepted.statusCode, 200);
    assert.equal(accepted.json().status, 'accepted');

    const overviewA = await app.inject({ method: 'GET', url: '/api/v1/friends/overview', headers: headers('user-a') });
    assert.equal(overviewA.json().friends.length, 1);
    assert.equal(overviewA.json().friends[0].id, 'user-b');
    const overviewBAfter = await app.inject({ method: 'GET', url: '/api/v1/friends/overview', headers: headers('user-b') });
    assert.equal(overviewBAfter.json().friends[0].id, 'user-a');
    assert.equal(overviewBAfter.json().incoming.length, 0);

    const message = await app.inject({ method: 'POST', url: '/api/v1/friends/user-b/messages', headers: headers('user-a'), payload: { text: 'Study at 8 tonight?' } });
    assert.equal(message.statusCode, 201);
    assert.equal(message.json().text, 'Study at 8 tonight?');

    const inboxB = await app.inject({ method: 'GET', url: '/api/v1/friends/overview', headers: headers('user-b') });
    assert.equal(inboxB.json().friends[0].unread, 1);
    assert.equal(inboxB.json().friends[0].lastMessage, 'Study at 8 tonight?');

    const history = await app.inject({ method: 'GET', url: '/api/v1/friends/user-a/messages', headers: headers('user-b') });
    assert.equal(history.statusCode, 200);
    assert.equal(history.json().length, 1);
    assert.equal(history.json()[0].mine, false);

    const inboxAfterRead = await app.inject({ method: 'GET', url: '/api/v1/friends/overview', headers: headers('user-b') });
    assert.equal(inboxAfterRead.json().friends[0].unread, 0);

    const empty = await app.inject({ method: 'POST', url: '/api/v1/friends/user-b/messages', headers: headers('user-a'), payload: { text: '   ' } });
    assert.equal(empty.statusCode, 400);

    const removed = await app.inject({ method: 'DELETE', url: '/api/v1/friends/user-b', headers: headers('user-a') });
    assert.equal(removed.statusCode, 200);
    const afterRemove = await app.inject({ method: 'POST', url: '/api/v1/friends/user-b/messages', headers: headers('user-a'), payload: { text: 'still there?' } });
    assert.equal(afterRemove.statusCode, 403);
  });
});

test('friend presence reports online and last seen, and chat works both ways', async () => {
  await withApp(async app => {
    const sent = await app.inject({ method: 'POST', url: '/api/v1/friends/invitations', headers: headers('user-a'), payload: { toUserId: 'user-b' } });
    await app.inject({ method: 'PATCH', url: `/api/v1/friends/invitations/${sent.json().id}`, headers: headers('user-b'), payload: { status: 'accepted' } });

    const before = await app.inject({ method: 'GET', url: '/api/v1/friends/overview', headers: headers('user-a') });
    assert.equal(before.json().friends[0].online, false);
    assert.equal(before.json().friends[0].lastSeenAt, null);
    assert.equal(typeof before.json().serverTime, 'string');

    const heartbeat = await app.inject({ method: 'POST', url: '/api/v1/presence', headers: headers('user-b') });
    assert.equal(heartbeat.statusCode, 200);
    assert.equal(heartbeat.json().ok, true);

    const online = await app.inject({ method: 'GET', url: '/api/v1/friends/overview', headers: headers('user-a') });
    assert.equal(online.json().friends[0].online, true);
    assert.equal(typeof online.json().friends[0].lastSeenAt, 'string');

    const reply = await app.inject({ method: 'POST', url: '/api/v1/friends/user-a/messages', headers: headers('user-b'), payload: { text: 'Reply from B' } });
    assert.equal(reply.statusCode, 201);
    const inboxA = await app.inject({ method: 'GET', url: '/api/v1/friends/overview', headers: headers('user-a') });
    assert.equal(inboxA.json().friends[0].unread, 1);
    assert.equal(inboxA.json().friends[0].lastMessage, 'Reply from B');
    const historyA = await app.inject({ method: 'GET', url: '/api/v1/friends/user-b/messages', headers: headers('user-a') });
    assert.equal(historyA.statusCode, 200);
    assert.equal(historyA.json()[0].mine, false);
  });
});

test('women-only preference is normalised to any for non-female profiles', async () => {
  await withApp(async app => {
    const male = await app.inject({ method: 'PUT', url: '/api/v1/profile', headers: headers('man-profile'), payload: { name: 'Man', gender: 'male', matchingPreference: 'women-only' } });
    assert.equal(male.statusCode, 200);
    assert.equal(male.json().matchingPreference, 'any');
    const fetched = await app.inject({ method: 'GET', url: '/api/v1/profile', headers: headers('man-profile') });
    assert.equal(fetched.json().gender, 'male');
    assert.equal(fetched.json().matchingPreference, 'any');

    const female = await app.inject({ method: 'PUT', url: '/api/v1/profile', headers: headers('woman-profile'), payload: { name: 'Woman', gender: 'female', matchingPreference: 'women-only' } });
    assert.equal(female.statusCode, 200);
    assert.equal(female.json().matchingPreference, 'women-only');
    const fetchedFemale = await app.inject({ method: 'GET', url: '/api/v1/profile', headers: headers('woman-profile') });
    assert.equal(fetchedFemale.json().matchingPreference, 'women-only');
  });
});

test('a man cannot be matched into a women-only pod that a woman created', async () => {
  await withApp(async app => {
    await app.inject({ method: 'PUT', url: '/api/v1/profile', headers: headers('woman-1'), payload: { name: 'Woman One', gender: 'female', matchingPreference: 'women-only' } });
    await app.inject({ method: 'PUT', url: '/api/v1/profile', headers: headers('man-1'), payload: { name: 'Man One', gender: 'male', matchingPreference: 'any' } });
    const womenPod = await app.inject({ method: 'POST', url: '/api/v1/matching', headers: headers('woman-1'), payload: { mode: 'One-to-one', language: 'English', learningPath: 'Computer Science & AI', matchingPreference: 'women-only' } });
    assert.equal(womenPod.statusCode, 201);
    assert.equal(womenPod.json().capacity, 2);
    const manMatch = await app.inject({ method: 'POST', url: '/api/v1/matching', headers: headers('man-1'), payload: { mode: 'One-to-one', language: 'English', learningPath: 'Computer Science & AI', matchingPreference: 'any' } });
    assert.equal(manMatch.statusCode, 201);
    assert.notEqual(manMatch.json().id, womenPod.json().id);
    const joinedByCode = await app.inject({ method: 'POST', url: '/api/v1/pods/join', headers: headers('man-1'), payload: { invitationCode: womenPod.json().invitationCode } });
    assert.equal(joinedByCode.statusCode, 403);
    assert.equal(joinedByCode.json().error, 'women-only pod');
    await app.inject({ method: 'PUT', url: '/api/v1/profile', headers: headers('woman-2'), payload: { name: 'Woman Two', gender: 'female', matchingPreference: 'any' } });
    const joinedWoman = await app.inject({ method: 'POST', url: '/api/v1/pods/join', headers: headers('woman-2'), payload: { invitationCode: womenPod.json().invitationCode } });
    assert.equal(joinedWoman.statusCode, 201);
    assert.equal(joinedWoman.json().memberCount, 2);
  });
});

test('women-only applies only to one-to-one pods', async () => {
  await withApp(async app => {
    await app.inject({ method: 'PUT', url: '/api/v1/profile', headers: headers('woman-random'), payload: { name: 'Woman Random', gender: 'female', matchingPreference: 'women-only' } });
    const created = await app.inject({ method: 'POST', url: '/api/v1/matching', headers: headers('woman-random'), payload: { mode: 'Random pod', language: 'English', matchingPreference: 'women-only' } });
    assert.equal(created.statusCode, 201);
    assert.equal(created.json().capacity, 6);
    assert.equal(created.json().podType, 'study');
    assert.equal(created.json().womenOnly, 0);
  });
});

test('private groups are never joined by matching and only open by invite code', async () => {
  await withApp(async app => {
    const owner = await app.inject({ method: 'POST', url: '/api/v1/matching', headers: headers('owner-1'), payload: { mode: 'Private group', language: 'English', learningPath: 'Computer Science & AI' } });
    assert.equal(owner.statusCode, 201);
    assert.equal(owner.json().privateGroup, 1);
    assert.equal(owner.json().capacity, 6);
    const other = await app.inject({ method: 'POST', url: '/api/v1/matching', headers: headers('other-1'), payload: { mode: 'Private group', language: 'English', learningPath: 'Computer Science & AI' } });
    assert.equal(other.statusCode, 201);
    assert.notEqual(other.json().id, owner.json().id);
    const joined = await app.inject({ method: 'POST', url: '/api/v1/pods/join', headers: headers('friend-1'), payload: { invitationCode: owner.json().invitationCode } });
    assert.equal(joined.statusCode, 201);
    assert.equal(joined.json().id, owner.json().id);
    assert.equal(joined.json().memberCount, 2);
  });
});

test('random pod joins an open pod while preferred match keeps the learning path', async () => {
  await withApp(async app => {
    const first = await app.inject({ method: 'POST', url: '/api/v1/matching', headers: headers('random-1'), payload: { mode: 'Random pod', language: 'English', learningPath: 'Computer Science & AI' } });
    const randomJoin = await app.inject({ method: 'POST', url: '/api/v1/matching', headers: headers('random-2'), payload: { mode: 'Random pod', language: 'English', learningPath: 'NEET-UG' } });
    assert.equal(randomJoin.statusCode, 200);
    assert.equal(randomJoin.json().id, first.json().id);
    const preferred = await app.inject({ method: 'POST', url: '/api/v1/matching', headers: headers('pref-1'), payload: { mode: 'Preferred match', language: 'English', learningPath: 'Computer Science & AI' } });
    const differentPath = await app.inject({ method: 'POST', url: '/api/v1/matching', headers: headers('pref-2'), payload: { mode: 'Preferred match', language: 'English', learningPath: 'NEET-UG' } });
    assert.equal(differentPath.statusCode, 201);
    assert.notEqual(differentPath.json().id, preferred.json().id);
  });
});
