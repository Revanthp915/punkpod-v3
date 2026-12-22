import Fastify, { type FastifyInstance, type FastifyRequest } from 'fastify';
import cors from '@fastify/cors';
import type Database from 'better-sqlite3';
import { config } from './config.js';
import { createDatabase, id, now } from './db.js';
import { parseCompletedSession } from './focus.js';
import { randomBytes } from 'node:crypto';
import { authenticatedUser, registerAuth } from './auth.js';
import { registerActivity } from './activity.js';
import { registerMedia } from './media.js';
import { registerRooms } from './rooms.js';
import { recordLearningSessionContext, registerLearning, resolveLearningContext, taxonomyNode } from './learning.js';

type Body = Record<string, unknown>;
const text = (v: unknown, fallback = '') => typeof v === 'string' ? v.trim() : fallback;
const currentUser = (req: FastifyRequest) => authenticatedUser(req)?.id ?? '';
const bodyOf = (req: { body: unknown }) => (req.body && typeof req.body === 'object' ? req.body as Body : {});
const bool = (v: unknown) => v === true || v === 1;
const invitationCode = () => randomBytes(4).toString('hex').toUpperCase();
const validGenders = new Set(['female', 'male', 'nonbinary', 'unspecified']);
const validPreferences = new Set(['any', 'women-only']);
const validAvatar = (value: unknown) => typeof value === 'string' && /^[a-z0-9_-]{1,64}$/i.test(value);
const taskPeriods = new Set(['today', 'week', 'month']);
type TaskPeriod = 'today' | 'week' | 'month';
const normalizeTaskPeriod = (value: unknown): TaskPeriod | null => {
  if (typeof value !== 'string') return null;
  const normalized = value.trim().toLowerCase();
  if (normalized === 'today' || normalized === 'daily') return 'today';
  if (normalized === 'week' || normalized === 'this week' || normalized === 'this-week' || normalized === 'this_week' || normalized === 'weekly') return 'week';
  if (normalized === 'month' || normalized === 'this month' || normalized === 'this-month' || normalized === 'this_month' || normalized === 'monthly') return 'month';
  return null;
};
const taskPeriodError = { error: 'period must be Today, This Week, or This Month' };

type PodRow = {
  id: string;
  mode: string;
  language: string;
  learningPath: string | null;
  podType: string;
  capacity: number;
  womenOnly?: number;
  privateGroup?: number;
  invitationCode: string | null;
  createdAt: string;
  memberCount: number;
  learningProfileId: string | null;
  primarySubjectId: string | null;
  studyStyle: string | null;
  sessionGoal: string | null;
  contextJson: string;
};

const podSelect = `
  SELECT p.id,p.mode,p.language,p.learning_path as learningPath,
         p.pod_type as podType,p.capacity,p.women_only as womenOnly,p.private_group as privateGroup,p.invitation_code as invitationCode,
         p.created_at as createdAt,COUNT(pm.user_id) as memberCount,
         p.learning_profile_id as learningProfileId,p.primary_subject_id as primarySubjectId,
         p.study_style as studyStyle,p.session_goal as sessionGoal,p.context_json as contextJson
  FROM pods p LEFT JOIN pod_members pm ON pm.pod_id=p.id
  WHERE p.id=? GROUP BY p.id`;

export function buildApp(db = createDatabase(config.databaseFile)): FastifyInstance {
  const app = Fastify({ logger: true });
  app.register(cors, { origin: config.publicOrigin || true, credentials: true });
  registerAuth(app, db, {
    allowDemoAuth: config.allowDemoAuth,
    production: config.production,
    publicOrigin: config.publicOrigin || undefined,
  });
  app.addHook('onClose', async () => db.close());
  const ensureUser = (userId: string) => db.prepare('INSERT INTO users(id,name,created_at) VALUES (?,?,?) ON CONFLICT(id) DO NOTHING').run(userId, 'PunkPod member', now());
  const cleanupMessages = () => { db.prepare("DELETE FROM room_messages WHERE julianday(created_at) < julianday('now','-30 days')").run(); db.prepare("DELETE FROM direct_messages WHERE julianday(created_at) < julianday('now','-30 days')").run(); };
  cleanupMessages();
  const cleanupTimer = setInterval(cleanupMessages, 60 * 60 * 1000); cleanupTimer.unref();
  app.addHook('onRequest', async (request) => { if (request.url.includes('/messages')) cleanupMessages(); });
  app.addHook('onClose', async () => clearInterval(cleanupTimer));
  const isAdmin = (userId: string) => Boolean(db.prepare("SELECT 1 FROM users WHERE id=? AND role='admin'").get(userId));
  const memberOf = (podId: string, userId: string) => Boolean(db.prepare('SELECT 1 FROM pod_members WHERE pod_id=? AND user_id=?').get(podId, userId));
  const areFriends = (a: string, b: string) => Boolean(db.prepare("SELECT 1 FROM friendships WHERE ((user_id=? AND friend_id=?) OR (user_id=? AND friend_id=?)) AND status='accepted' LIMIT 1").get(a, b, b, a));
  const podDetail = (podId: string) => {
    const pod = db.prepare(podSelect).get(podId) as PodRow | undefined;
    if (!pod) return null;
    let context: Record<string, unknown> = {};
    try { context = JSON.parse(pod.contextJson || '{}'); } catch { /* malformed legacy context stays empty */ }
    return {
      ...pod,
      subject: taxonomyNode(db, pod.primarySubjectId),
      context,
      members: db.prepare('SELECT u.id,u.name,pm.joined_at as joinedAt FROM pod_members pm JOIN users u ON u.id=pm.user_id WHERE pm.pod_id=? ORDER BY pm.joined_at').all(podId),
    };
  };
  registerLearning(app, db, currentUser, ensureUser);

  const health = async () => ({ ok: true, service: 'punkpod-api', premium: config.premiumEnabled, authentication: config.production ? 'session' : 'session-or-explicit-demo' });
  app.get('/health', health);
  app.get('/api/v1/health', health);
  app.get('/api/v1/catalogue', async (req) => {
    const q = text((req.query as Body).q).toLowerCase(); const type = text((req.query as Body).type).toLowerCase();
    const rows = db.prepare('SELECT id,type,title,description,tags FROM catalogue WHERE (? = "" OR lower(title || " " || description || " " || tags) LIKE ?) AND (? = "" OR type = ?) ORDER BY title').all(q, `%${q}%`, type, type) as Array<Record<string, unknown>>;
    return rows.map(row => ({ ...row, tags: JSON.parse(String(row.tags)) }));
  });

  app.get('/api/v1/profile', async (req) => db.prepare('SELECT u.id,u.name,u.email,p.language,p.learning_path as learningPath,p.mode,p.onboarding_complete as onboardingComplete,p.age,p.gender,p.matching_preference as matchingPreference,p.avatar_id as avatarId FROM users u LEFT JOIN profiles p ON p.user_id=u.id WHERE u.id=?').get(currentUser(req)) ?? { id: currentUser(req), onboardingComplete: false });
  app.put('/api/v1/profile', async (req, reply) => {
    const userId = currentUser(req); const b = bodyOf(req); const name = text(b.name, 'PunkPod member');
    const previous = db.prepare('SELECT age,gender,matching_preference as matchingPreference,avatar_id as avatarId FROM profiles WHERE user_id=?').get(userId) as { age?: number | null; gender?: string; matchingPreference?: string; avatarId?: string | null } | undefined;
    const age = b.age === undefined ? (previous?.age ?? null) : (b.age === null ? null : Number(b.age));
    const gender = (b.gender === undefined ? (previous?.gender ?? 'unspecified') : text(b.gender, 'unspecified')).toLowerCase(); const matchingPreference = (b.matchingPreference === undefined ? (previous?.matchingPreference ?? 'any') : text(b.matchingPreference, 'any')).toLowerCase();
    const avatarId = b.avatarId === undefined ? (previous?.avatarId ?? null) : (b.avatarId === null ? null : b.avatarId);
    if (age !== null && (!Number.isInteger(age) || age < 13 || age > 120)) return reply.code(400).send({ error: 'age must be a whole number from 13 to 120' });
    if (!validGenders.has(gender) || !validPreferences.has(matchingPreference)) return reply.code(400).send({ error: 'invalid gender or matchingPreference' });
    const safePreference = matchingPreference === 'women-only' && gender !== 'female' ? 'any' : matchingPreference;
    if (avatarId !== null && !validAvatar(avatarId)) return reply.code(400).send({ error: 'avatarId must be a safe avatar identifier' });
    const timestamp = now();
    db.prepare('INSERT INTO users(id,name,email,created_at) VALUES (?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,email=COALESCE(excluded.email,users.email)').run(userId, name, text(b.email) || null, timestamp);
    db.prepare('INSERT INTO profiles(user_id,language,learning_path,mode,onboarding_complete,age,gender,matching_preference,avatar_id,updated_at) VALUES (?,?,?,?,1,?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET language=excluded.language,learning_path=excluded.learning_path,mode=excluded.mode,onboarding_complete=1,age=excluded.age,gender=excluded.gender,matching_preference=excluded.matching_preference,avatar_id=excluded.avatar_id,updated_at=excluded.updated_at').run(userId, text(b.language, 'English'), text(b.learningPath), text(b.mode, 'Focused pods'), age, gender, safePreference, avatarId, timestamp);
    return reply.code(200).send({ userId, language: text(b.language, 'English'), learningPath: text(b.learningPath), mode: text(b.mode, 'Focused pods'), onboardingComplete: true, age, gender, matchingPreference: safePreference, avatarId });
  });

  app.post('/api/v1/matching', async (req, reply) => {
    const userId = currentUser(req);
    ensureUser(userId);
    const b = bodyOf(req);
    const savedPreference = (db.prepare('SELECT matching_preference as matchingPreference FROM profiles WHERE user_id=?').get(userId) as { matchingPreference?: string } | undefined)?.matchingPreference;
    const preference = text(b.matchingPreference, savedPreference || 'any').toLowerCase();
    if (!validPreferences.has(preference)) return reply.code(400).send({ error: 'invalid matchingPreference' });
    if (preference === 'women-only' && (db.prepare('SELECT gender FROM profiles WHERE user_id=?').get(userId) as { gender?: string } | undefined)?.gender !== 'female') return reply.code(400).send({ error: 'women-only matching requires a female profile' });
    const learningContext = resolveLearningContext(db, userId, b);
    const sessionContextId = recordLearningSessionContext(db, userId, learningContext);
    const mode = text(b.mode, 'Random pod');
    const isPrivate = /private/i.test(mode);
    const randomMode = /random/i.test(mode);
    const randomFlag = randomMode ? 1 : 0;
    const oneToOne = /one[\s-]*to[\s-]*one|1\s*[:\-]\s*1/i.test(mode);
    const womenOnly = preference === 'women-only' && oneToOne;
    const womenOnlyFlag = womenOnly ? 1 : 0;
    const capacity = oneToOne ? 2 : 6;
    const podType = oneToOne ? 'one_to_one' : 'study';
    const subjectId = learningContext.subjectNodeId;
    const learningPath = learningContext.learningPath;
    const subjectScore = (candidateId: string | null) => {
      if (!subjectId || !candidateId) return candidateId === subjectId ? 80 : 0;
      if (candidateId === subjectId) return 100;
      const related = db.prepare(`
        SELECT 1 FROM taxonomy_relationships
        WHERE ((from_node_id=? AND to_node_id=?) OR (from_node_id=? AND to_node_id=?))
          AND relationship_type IN ('contextualizes','shared-subject','same-subject','uses-subject')
        LIMIT 1
      `).get(candidateId, subjectId, subjectId, candidateId);
      return related ? 65 : 0;
    };
    // An IMMEDIATE transaction serializes the read-and-join decision with other
    // writers. The capacity predicate is evaluated while SQLite holds the write lock.
    const transaction = db.transaction(() => {
      const existing = db.prepare(`
        SELECT p.id FROM pods p JOIN pod_members pm ON pm.pod_id=p.id
        WHERE p.mode=? AND p.language=? AND p.capacity=? AND p.pod_type=? AND p.women_only=? AND p.private_group=0
          AND (?=1 OR p.learning_path=? OR p.learning_path IS NULL OR ?='')
          AND (?=1 OR p.primary_subject_id=? OR p.primary_subject_id IS NULL OR ? IS NULL)
          AND pm.user_id=? LIMIT 1
      `).get(mode, learningContext.language, capacity, podType, womenOnlyFlag, randomFlag, learningPath, learningPath, randomFlag, subjectId, subjectId, userId) as { id: string } | undefined;
      if (existing) return { podId: existing.id, created: false };
      const candidates = (isPrivate ? [] : db.prepare(`
        SELECT p.id,p.primary_subject_id as primarySubjectId,p.language,p.study_style as studyStyle,
               p.session_goal as sessionGoal,p.learning_path as learningPath,p.created_at as createdAt,
               COUNT(pm.user_id) as memberCount
        FROM pods p
        LEFT JOIN pod_members pm ON pm.pod_id=p.id
        LEFT JOIN profiles candidate ON candidate.user_id=pm.user_id
        WHERE p.mode=? AND p.capacity=? AND p.pod_type=? AND p.women_only=? AND p.private_group=0
          AND (p.language=? OR p.language IS NULL)
          AND (?=1 OR p.learning_path=? OR p.learning_path IS NULL OR ?='')
          AND (?=0 OR NOT EXISTS (SELECT 1 FROM pod_members x JOIN profiles xp ON xp.user_id=x.user_id WHERE x.pod_id=p.id AND COALESCE(xp.gender,'unspecified')<>'female'))
        GROUP BY p.id
        HAVING COUNT(pm.user_id) < p.capacity
        ORDER BY p.created_at
      `).all(mode, capacity, podType, womenOnlyFlag, learningContext.language, randomFlag, learningPath, learningPath, womenOnlyFlag)) as Array<{ id: string; primarySubjectId: string | null; language: string; studyStyle: string | null; sessionGoal: string | null; learningPath: string | null; createdAt: string; memberCount: number }>;
      candidates.sort((left, right) => {
        const score = (candidate: typeof left) => subjectScore(candidate.primarySubjectId)
          + (candidate.language === learningContext.language ? 40 : 0)
          + (candidate.studyStyle === learningContext.studyStyle ? 10 : 0)
          + (candidate.sessionGoal === learningContext.sessionGoal ? 10 : 0)
          + (candidate.learningPath === learningPath ? 15 : 0);
        return score(right) - score(left) || left.createdAt.localeCompare(right.createdAt);
      });
      const pod = candidates[0];
      const podId = pod?.id ?? id();
      if (!pod) {
        db.prepare(`
          INSERT INTO pods(
            id,mode,language,learning_path,pod_type,capacity,invitation_code,created_at,
            learning_profile_id,primary_subject_id,study_style,session_goal,context_json,women_only,private_group
          ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
        `).run(
          podId,
          mode,
          learningContext.language,
          learningPath || null,
          podType,
          capacity,
          invitationCode(),
          now(),
          learningContext.profileId,
          learningContext.subjectNodeId,
          learningContext.studyStyle,
          learningContext.sessionGoal,
          JSON.stringify(learningContext.context),
          womenOnlyFlag,
          isPrivate ? 1 : 0,
        );
      }
      db.prepare('INSERT INTO pod_members(pod_id,user_id,joined_at) VALUES (?,?,?) ON CONFLICT(pod_id,user_id) DO NOTHING').run(podId, userId, now());
      return { podId, created: !pod };
    });
    const result = transaction.immediate();
    const pod = db.prepare(podSelect).get(result.podId) as PodRow;
    const response = {
      ...pod,
      subject: taxonomyNode(db, pod.primarySubjectId),
      context: (() => { try { return JSON.parse(pod.contextJson || '{}'); } catch { return {}; } })(),
      sessionContextId,
    };
    return reply.code(result.created ? 201 : 200).send(response);
  });
  app.get('/api/v1/pods', async (req) => {
    const me = currentUser(req);
    return db.prepare(`
      SELECT p.id, p.mode, p.language, p.learning_path AS learningPath, p.pod_type AS podType,
             p.capacity, p.invitation_code AS invitationCode, p.created_at AS createdAt,
             (SELECT COUNT(*) FROM pod_members x WHERE x.pod_id=p.id) AS memberCount,
             (SELECT text FROM room_messages m WHERE m.pod_id=p.id ORDER BY m.created_at DESC LIMIT 1) AS lastMessage,
             (SELECT created_at FROM room_messages m WHERE m.pod_id=p.id ORDER BY m.created_at DESC LIMIT 1) AS lastMessageAt
      FROM pods p JOIN pod_members pm ON pm.pod_id=p.id
      WHERE pm.user_id=?
      ORDER BY COALESCE(lastMessageAt, p.created_at) DESC
    `).all(me);
  });
  app.post('/api/v1/pods/join', async (req, reply) => {
    const userId = currentUser(req);
    const code = text(bodyOf(req).invitationCode).toUpperCase();
    if (!code) return reply.code(400).send({ error: 'invitationCode is required' });
    const podRow = db.prepare('SELECT id, capacity, women_only AS womenOnly FROM pods WHERE upper(invitation_code)=?').get(code) as { id: string; capacity: number; womenOnly: number } | undefined;
    if (!podRow) return reply.code(404).send({ error: 'invite code not found' });
    if (podRow.womenOnly && (db.prepare('SELECT gender FROM profiles WHERE user_id=?').get(userId) as { gender?: string } | undefined)?.gender !== 'female') return reply.code(403).send({ error: 'women-only pod' });
    if (db.prepare('SELECT 1 FROM room_restrictions WHERE pod_id=? AND user_id=? AND expires_at > ?').get(podRow.id, userId, now())) return reply.code(403).send({ error: 'temporarily restricted from this room' });
    ensureUser(userId);
    const join = db.transaction(() => {
      if (memberOf(podRow.id, userId)) return { ok: true as const, created: false };
      const count = (db.prepare('SELECT COUNT(*) AS count FROM pod_members WHERE pod_id=?').get(podRow.id) as { count: number }).count;
      if (count >= podRow.capacity) return { ok: false as const };
      db.prepare('INSERT OR IGNORE INTO pod_members(pod_id,user_id,joined_at) VALUES (?,?,?)').run(podRow.id, userId, now());
      return { ok: true as const, created: true };
    });
    const result = join.immediate();
    if (!result.ok) return reply.code(409).send({ error: 'pod is full' });
    return reply.code(result.created ? 201 : 200).send(podDetail(podRow.id));
  });
  app.get('/api/v1/pods/:id', async (req, reply) => { const podId = (req.params as { id: string }).id; const userId = currentUser(req); const pod = db.prepare(podSelect).get(podId) as PodRow | undefined; if (!pod) return reply.code(404).send({ error: 'pod not found' }); if (!memberOf(podId, userId)) return reply.code(403).send({ error: 'join the pod first' }); if (db.prepare("SELECT 1 FROM room_restrictions WHERE pod_id=? AND user_id=? AND expires_at > ?").get(podId, userId, now())) return reply.code(403).send({ error: 'temporarily restricted from this room' }); let context: Record<string, unknown> = {}; try { context = JSON.parse(pod.contextJson || '{}'); } catch { /* malformed legacy context stays empty */ } return { ...pod, subject: taxonomyNode(db, pod.primarySubjectId), context, members: db.prepare('SELECT u.id,u.name,pm.joined_at as joinedAt FROM pod_members pm JOIN users u ON u.id=pm.user_id WHERE pm.pod_id=? ORDER BY pm.joined_at').all(podId) }; });
  app.post('/api/v1/pods/:id/leave', async (req, reply) => { const result = db.prepare('DELETE FROM pod_members WHERE pod_id=? AND user_id=?').run((req.params as { id: string }).id, currentUser(req)); return result.changes ? { left: true } : reply.code(404).send({ error: 'membership not found' }); });
  app.get('/api/v1/pods/:id/messages', async (req, reply) => { const podId = (req.params as { id: string }).id; const userId = currentUser(req); if (!memberOf(podId, userId)) return reply.code(403).send({ error: 'join the pod first' }); if (db.prepare("SELECT 1 FROM room_restrictions WHERE pod_id=? AND user_id=? AND expires_at > ?").get(podId, userId, now())) return reply.code(403).send({ error: 'temporarily restricted from this room' }); const messages = db.prepare('SELECT m.id,m.pod_id as podId,m.text,m.reply_to as replyTo,m.created_at as createdAt,u.id as userId,u.name FROM room_messages m JOIN users u ON u.id=m.user_id WHERE m.pod_id=? ORDER BY m.created_at').all(podId) as Array<Record<string, unknown>>; const reactions = db.prepare('SELECT message_id as messageId,emoji,COUNT(*) as count FROM message_reactions WHERE message_id IN (SELECT id FROM room_messages WHERE pod_id=?) GROUP BY message_id,emoji').all(podId) as Array<Record<string, unknown>>; return messages.map(message => ({ ...message, messageId: message.id, roomId: message.podId, senderId: message.userId, timestamp: message.createdAt, reactions: reactions.filter(reaction => reaction.messageId === message.id).map(reaction => ({ emoji: reaction.emoji, count: reaction.count })) })); });
  app.post('/api/v1/pods/:id/messages', async (req, reply) => { const podId = (req.params as { id: string }).id; const userId = currentUser(req); const b = bodyOf(req); const message = { id: id(), text: text(b.text), replyTo: text(b.replyTo) || null, createdAt: now() }; if (!message.text || message.text.length > 2000) return reply.code(400).send({ error: 'text is required and must be at most 2000 characters' }); if (!memberOf(podId, userId)) return reply.code(403).send({ error: 'join the pod first' }); if (db.prepare("SELECT 1 FROM room_restrictions WHERE pod_id=? AND user_id=? AND expires_at > ?").get(podId, userId, now())) return reply.code(403).send({ error: 'temporarily restricted from this room' }); ensureUser(userId); db.prepare('INSERT INTO room_messages(id,pod_id,user_id,text,reply_to,created_at) VALUES (?,?,?,?,?,?)').run(message.id,podId,userId,message.text,message.replyTo,message.createdAt); return reply.code(201).send({ ...message, messageId: message.id, roomId: podId, userId, senderId: userId, createdAt: message.createdAt, timestamp: message.createdAt, reactions: [] }); });
  app.post('/api/v1/pods/:id/messages/:messageId/reactions', async (req, reply) => { const podId = (req.params as { id: string }).id; const messageId = (req.params as { messageId: string }).messageId; const userId = currentUser(req); const emoji = text(bodyOf(req).emoji); if (!emoji || [...emoji].length > 8) return reply.code(400).send({ error: 'a short emoji is required' }); const member = db.prepare('SELECT 1 FROM pod_members WHERE pod_id=? AND user_id=?').get(podId, userId); const message = db.prepare('SELECT 1 FROM room_messages WHERE id=? AND pod_id=?').get(messageId, podId); if (!member || !message) return reply.code(403).send({ error: 'join the pod first' }); ensureUser(userId); db.prepare('INSERT OR IGNORE INTO message_reactions(message_id,user_id,emoji,created_at) VALUES (?,?,?,?)').run(messageId,userId,emoji,now()); return { messageId, emoji }; });
  app.get('/api/v1/pods/:id/direct-messages/:userId', async (req, reply) => { const podId = (req.params as { id: string }).id; const otherUserId = (req.params as { userId: string }).userId; const userId = currentUser(req); const member = db.prepare('SELECT 1 FROM pod_members WHERE pod_id=? AND user_id=?').get(podId, userId) && db.prepare('SELECT 1 FROM pod_members WHERE pod_id=? AND user_id=?').get(podId, otherUserId); if (!member) return reply.code(403).send({ error: 'both users must be pod members' }); return db.prepare('SELECT id,from_user_id as fromUserId,to_user_id as toUserId,text,created_at as createdAt FROM direct_messages WHERE pod_id=? AND ((from_user_id=? AND to_user_id=?) OR (from_user_id=? AND to_user_id=?)) ORDER BY created_at').all(podId,userId,otherUserId,otherUserId,userId); });
  app.post('/api/v1/pods/:id/direct-messages/:userId', async (req, reply) => { const podId = (req.params as { id: string }).id; const toUserId = (req.params as { userId: string }).userId; const fromUserId = currentUser(req); const message = { id: id(), text: text(bodyOf(req).text), createdAt: now() }; if (!message.text || message.text.length > 2000 || toUserId === fromUserId) return reply.code(400).send({ error: 'a message to another member is required and must be at most 2000 characters' }); const members = db.prepare('SELECT COUNT(*) AS count FROM pod_members WHERE pod_id=? AND user_id IN (?,?)').get(podId,fromUserId,toUserId) as { count: number }; if (members.count !== 2) return reply.code(403).send({ error: 'both users must be pod members' }); ensureUser(fromUserId); ensureUser(toUserId); db.prepare('INSERT INTO direct_messages(id,pod_id,from_user_id,to_user_id,text,created_at) VALUES (?,?,?,?,?,?)').run(message.id,podId,fromUserId,toUserId,message.text,message.createdAt); return reply.code(201).send({ ...message, fromUserId, toUserId }); });

  app.get('/api/v1/friends', async req => {
    const me = currentUser(req);
    return db.prepare(`
      SELECT DISTINCT CASE WHEN f.user_id=? THEN f.friend_id ELSE f.user_id END AS friendId,
             u.name, f.status, f.created_at AS createdAt
      FROM friendships f
      JOIN users u ON u.id = CASE WHEN f.user_id=? THEN f.friend_id ELSE f.user_id END
      WHERE (f.user_id=? OR f.friend_id=?) AND f.status='accepted'
      ORDER BY u.name
    `).all(me, me, me, me);
  });
  app.get('/api/v1/friends/overview', async req => {
    const me = currentUser(req);
    const serverTime = now();
    const serverMs = Date.parse(serverTime);
    const friends = db.prepare(`
      SELECT DISTINCT CASE WHEN f.user_id=? THEN f.friend_id ELSE f.user_id END AS id, u.name, u.last_seen_at AS lastSeenAt
      FROM friendships f
      JOIN users u ON u.id = CASE WHEN f.user_id=? THEN f.friend_id ELSE f.user_id END
      WHERE (f.user_id=? OR f.friend_id=?) AND f.status='accepted'
      ORDER BY u.name
    `).all(me, me, me, me) as Array<{ id: string; name: string; lastSeenAt: string | null }>;
    const rows = friends.map(friend => {
      const last = db.prepare('SELECT text, from_user_id AS fromUserId, created_at AS createdAt FROM friend_messages WHERE (from_user_id=? AND to_user_id=?) OR (from_user_id=? AND to_user_id=?) ORDER BY created_at DESC LIMIT 1').get(me, friend.id, friend.id, me) as { text?: string; fromUserId?: string; createdAt?: string } | undefined;
      const unread = (db.prepare('SELECT COUNT(*) AS count FROM friend_messages WHERE from_user_id=? AND to_user_id=? AND read_at IS NULL').get(friend.id, me) as { count: number }).count;
      const lastSeenMs = friend.lastSeenAt ? Date.parse(friend.lastSeenAt) : 0;
      const online = Boolean(lastSeenMs && serverMs - lastSeenMs <= 60_000);
      return { ...friend, lastSeenAt: friend.lastSeenAt || null, online, lastMessage: last?.text || '', lastMessageAt: last?.createdAt || '', lastMessageMine: last?.fromUserId === me, unread };
    });
    const incoming = db.prepare("SELECT i.id AS invitationId, i.from_user_id AS userId, u.name, i.pod_id AS podId, i.created_at AS createdAt FROM invitations i JOIN users u ON u.id=i.from_user_id WHERE i.to_user_id=? AND i.status='pending' ORDER BY i.created_at DESC").all(me);
    const outgoing = db.prepare("SELECT i.id AS invitationId, i.to_user_id AS userId, u.name, i.pod_id AS podId, i.created_at AS createdAt FROM invitations i JOIN users u ON u.id=i.to_user_id WHERE i.from_user_id=? AND i.status='pending' ORDER BY i.created_at DESC").all(me);
    return { friends: rows, incoming, outgoing, serverTime };
  });
  app.post('/api/v1/presence', async req => {
    const userId = currentUser(req);
    ensureUser(userId);
    const timestamp = now();
    db.prepare('UPDATE users SET last_seen_at=? WHERE id=?').run(timestamp, userId);
    return { ok: true, serverTime: timestamp };
  });
  app.delete('/api/v1/friends/:friendId', async (req, reply) => {
    const me = currentUser(req);
    const friendId = (req.params as { friendId: string }).friendId;
    const removed = db.prepare('DELETE FROM friendships WHERE (user_id=? AND friend_id=?) OR (user_id=? AND friend_id=?)').run(me, friendId, friendId, me);
    return removed.changes ? { removed: true } : reply.code(404).send({ error: 'friendship not found' });
  });
  app.get('/api/v1/friends/:friendId/messages', async (req, reply) => {
    const me = currentUser(req);
    const friendId = (req.params as { friendId: string }).friendId;
    if (!areFriends(me, friendId)) return reply.code(403).send({ error: 'friends only' });
    db.prepare('UPDATE friend_messages SET read_at=? WHERE from_user_id=? AND to_user_id=? AND read_at IS NULL').run(now(), friendId, me);
    const rows = db.prepare('SELECT id, from_user_id AS fromUserId, to_user_id AS toUserId, text, created_at AS createdAt FROM friend_messages WHERE (from_user_id=? AND to_user_id=?) OR (from_user_id=? AND to_user_id=?) ORDER BY created_at').all(me, friendId, friendId, me) as Array<Record<string, unknown>>;
    return rows.map(row => ({ ...row, mine: row.fromUserId === me }));
  });
  app.post('/api/v1/friends/:friendId/messages', async (req, reply) => {
    const me = currentUser(req);
    const friendId = (req.params as { friendId: string }).friendId;
    if (!areFriends(me, friendId)) return reply.code(403).send({ error: 'friends only' });
    const messageText = text(bodyOf(req).text);
    if (!messageText || messageText.length > 2000) return reply.code(400).send({ error: 'text is required and must be at most 2000 characters' });
    ensureUser(me);
    const message = { id: id(), fromUserId: me, toUserId: friendId, text: messageText, createdAt: now(), mine: true };
    db.prepare('INSERT INTO friend_messages(id,from_user_id,to_user_id,text,created_at) VALUES (?,?,?,?,?)').run(message.id, me, friendId, message.text, message.createdAt);
    return reply.code(201).send(message);
  });
  app.get('/api/v1/friends/invitations', async req => db.prepare("SELECT id,from_user_id as fromUserId,to_user_id as toUserId,pod_id as podId,status,created_at as createdAt FROM invitations WHERE from_user_id=? OR to_user_id=? ORDER BY created_at DESC").all(currentUser(req), currentUser(req)));
  app.post('/api/v1/friends/invitations', async (req, reply) => {
    const b = bodyOf(req);
    const fromUserId = currentUser(req);
    const toUserId = text(b.toUserId);
    if (!toUserId || toUserId === fromUserId) return reply.code(400).send({ error: 'a different toUserId is required' });
    ensureUser(fromUserId);
    ensureUser(toUserId);
    if (areFriends(fromUserId, toUserId)) return reply.code(409).send({ error: 'already friends' });
    const pending = db.prepare("SELECT id, from_user_id as fromUserId, to_user_id as toUserId, pod_id as podId, status, created_at as createdAt FROM invitations WHERE status='pending' AND ((from_user_id=? AND to_user_id=?) OR (from_user_id=? AND to_user_id=?)) LIMIT 1").get(fromUserId, toUserId, toUserId, fromUserId) as Record<string, unknown> | undefined;
    if (pending) return reply.code(200).send({ ...pending, existing: true });
    const invitation = { id: id(), fromUserId, toUserId, podId: text(b.podId) || null, status: 'pending', createdAt: now() };
    db.prepare('INSERT INTO invitations(id,from_user_id,to_user_id,pod_id,status,created_at) VALUES (?,?,?,?,?,?)').run(invitation.id, invitation.fromUserId, invitation.toUserId, invitation.podId, invitation.status, invitation.createdAt);
    return reply.code(201).send(invitation);
  });
  app.patch('/api/v1/friends/invitations/:id', async (req, reply) => {
    const status = text(bodyOf(req).status);
    if (!['accepted', 'declined'].includes(status)) return reply.code(400).send({ error: 'status must be accepted or declined' });
    const inviteId = (req.params as { id: string }).id;
    const me = currentUser(req);
    const invitation = db.prepare('SELECT * FROM invitations WHERE id=? AND to_user_id=?').get(inviteId, me) as Record<string, unknown> | undefined;
    if (!invitation) return reply.code(404).send({ error: 'invitation not found' });
    db.prepare('UPDATE invitations SET status=? WHERE id=?').run(status, inviteId);
    if (status === 'accepted') {
      ensureUser(String(invitation.from_user_id));
      db.prepare('INSERT OR IGNORE INTO friendships(user_id,friend_id,status,created_at) VALUES (?,?,?,?)').run(invitation.from_user_id, me, 'accepted', now());
      db.prepare('INSERT OR IGNORE INTO friendships(user_id,friend_id,status,created_at) VALUES (?,?,?,?)').run(me, invitation.from_user_id, 'accepted', now());
    }
    return { id: inviteId, status };
  });

  registerActivity(app, db, currentUser);
  registerMedia(app, db, authenticatedUser, { directory: config.mediaDirectory });
  registerRooms(app, db, currentUser);
  return app;
}

if (process.argv[1]?.endsWith('server.js') || process.argv[1]?.endsWith('server.ts')) buildApp().listen({ host: config.host, port: config.port }).catch(error => { console.error(error); process.exit(1); });
