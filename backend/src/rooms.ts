import { createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import type { FastifyInstance, FastifyReply, FastifyRequest, HTTPMethods } from 'fastify';
import type Database from 'better-sqlite3';

/**
 * Room routes are kept in a separate module so the server can register them
 * without coupling the room protocol to the matching/chat implementation.
 * RTC state is intentionally process-local. SDP and ICE candidates are
 * transient messages, never rows in SQLite and never written to logs here.
 */

type Body = Record<string, unknown>;
// Keep the adapter permissive: legacy server code uses a small headers-only
// request shape while the authenticated server passes FastifyRequest.
type CurrentUser = (request: any) => unknown;
type Handler = (request: FastifyRequest, reply: FastifyReply) => Promise<unknown> | unknown;

const API_PREFIXES = ['/api/v1', ''];
const RTC_TTL_DEFAULT = 45_000;
const RTC_EVENT_LIMIT = 128;
const RTC_SIGNAL_LIMIT = 120;
const RTC_SIGNAL_WINDOW = 60_000;
const REPORT_LIMIT = 10;
const REPORT_WINDOW = 15 * 60_000;

const now = () => new Date().toISOString();
const makeId = () => randomUUID();
const text = (value: unknown, fallback = '') => typeof value === 'string' ? value.trim() : fallback;
const bodyOf = (request: FastifyRequest): Body => request.body && typeof request.body === 'object' ? request.body as Body : {};
const queryOf = (request: FastifyRequest): Body => request.query && typeof request.query === 'object' ? request.query as Body : {};
const paramsOf = (request: FastifyRequest): Body => request.params && typeof request.params === 'object' ? request.params as Body : {};
const pathOf = (request: FastifyRequest) => request.url.split('?')[0];
const userIdentifier = (value: unknown) => typeof value === 'string'
  ? value.trim()
  : value && typeof value === 'object'
    ? text((value as { id?: unknown }).id)
    : '';

const jsonLength = (value: unknown) => {
  try {
    return Buffer.byteLength(JSON.stringify(value));
  } catch {
    return Number.POSITIVE_INFINITY;
  }
};

const validConnectionId = (value: string) => /^[A-Za-z0-9_-]{1,128}$/.test(value);
const validSessionId = (value: string) => /^[A-Za-z0-9_-]{1,160}$/.test(value);
const validToken = (value: string) => /^[A-Za-z0-9_-]{20,256}$/.test(value);

function constantTimeEqual(left: string, right: string) {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

function readEnvList(...names: string[]) {
  for (const name of names) {
    const value = process.env[name];
    if (!value) continue;
    const trimmed = value.trim();
    if (!trimmed) continue;
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (Array.isArray(parsed)) return parsed.flatMap(item => typeof item === 'string' ? [item] : []);
    } catch {
      // Comma-separated environment variables are the normal deployment form.
    }
    return trimmed.split(/[\s,]+/).filter(Boolean);
  }
  return [];
}

function safeIceUrl(value: string) {
  // Credentials embedded in a URL are long-lived by definition; require the
  // separate short-lived TURN credential path instead.
  return !value.includes('@') && /^(stun|turn|turns):[^\s]+$/i.test(value) ? value : null;
}

function buildIceServers() {
  const stunUrls = [...readEnvList('STUN_SERVERS', 'STUN_URLS', 'STUN_URL', 'STUN_SERVER', 'ICE_STUN_URLS', 'ICE_STUN_URL'), ...readEnvList('ICE_SERVERS', 'RTC_ICE_SERVERS')]
    .map(safeIceUrl)
    .filter((value): value is string => typeof value === 'string' && value.toLowerCase().startsWith('stun:'));
  const turnUrls = [...readEnvList('TURN_SERVERS', 'TURN_URLS', 'TURN_URL', 'TURN_SERVER', 'ICE_TURN_URLS', 'ICE_TURN_URL'), ...readEnvList('ICE_SERVERS', 'RTC_ICE_SERVERS')]
    .map(safeIceUrl)
    .filter((value): value is string => typeof value === 'string' && /^(turn|turns):/i.test(value));
  const iceServers: Array<Record<string, unknown>> = stunUrls.map(urls => ({ urls }));

  const secret = process.env.TURN_SECRET;
  const staticCredentialsAllowed = process.env.TURN_ALLOW_STATIC_CREDENTIALS === 'true';
  const staticUsername = text(process.env.TURN_USERNAME || process.env.TURN_USER || (secret ? 'punkpod' : ''));
  const staticPassword = text(process.env.TURN_PASSWORD || process.env.TURN_PASS);
  if (turnUrls.length && ((secret && staticUsername) || (staticCredentialsAllowed && staticUsername && staticPassword))) {
    let username = staticUsername;
    let credential = staticPassword;
    let ttlSeconds = 0;
    if (secret) {
      ttlSeconds = Math.min(3600, Math.max(60, Number(process.env.TURN_TTL_SECONDS ?? 900) || 900));
      const expires = Math.floor(Date.now() / 1000) + ttlSeconds;
      username = `${expires}:${staticUsername}`;
      credential = createHmac('sha1', secret).update(username).digest('base64');
    }
    iceServers.push({ urls: turnUrls, username, credential });
    return { iceServers, ttlSeconds: ttlSeconds || undefined };
  }
  // A TURN URL without safe credentials is not useful to a client and should
  // not accidentally disclose a long-lived password from the environment.
  return { iceServers, ttlSeconds: undefined };
}

interface EventMessage {
  id: number;
  type: 'participant.joined' | 'participant.left' | 'participant.updated' | 'signal';
  podId: string;
  createdAt: string;
  userId?: string;
  sessionId?: string;
  connectionId?: string;
  displayName?: string;
  presenceStatus?: string;
  mediaStatus?: string;
  reason?: string;
  fromSessionId?: string;
  fromUserId?: string;
  toSessionId?: string;
  signalType?: string;
  payload?: Record<string, unknown>;
}

interface RtcSession {
  podId: string;
  userId: string;
  sessionId: string;
  connectionId: string;
  token: string;
  createdAt: string;
  lastSeen: number;
  mediaStatus: 'offline' | 'connecting' | 'connected';
  events: EventMessage[];
  signalTimes: number[];
  waiters: Set<() => void>;
}

interface AccessResult {
  podId: string;
  podType: string;
  capacity: number;
}

function makeParticipant(db: Database.Database, session: RtcSession) {
  const user = db.prepare('SELECT name FROM users WHERE id=?').get(session.userId) as { name?: string } | undefined;
  return {
    userId: session.userId,
    sessionId: session.sessionId,
    connectionId: session.connectionId,
    displayName: user?.name || undefined,
    presenceStatus: 'online',
    mediaStatus: session.mediaStatus
  };
}

function addRoute(app: FastifyInstance, method: HTTPMethods, routePath: string, handler: Handler) {
  for (const prefix of API_PREFIXES) {
    const url = `${prefix}${routePath}` || '/';
    app.route({ method, url, handler: handler as never });
  }
}

function activeSuspension(db: Database.Database, userId: string, scope?: string) {
  const at = now();
  if (scope) {
    return db.prepare(`
      SELECT id,user_id as userId,scope,reason,evidence,note,starts_at as startsAt,expires_at as expiresAt
      FROM account_suspensions
      WHERE user_id=? AND revoked_at IS NULL AND starts_at<=?
        AND (expires_at IS NULL OR expires_at>?)
        AND (scope='account' OR scope=? OR (?='room' AND scope='chat') OR (?='rtc' AND scope='room'))
      ORDER BY CASE WHEN scope='account' THEN 0 ELSE 1 END, created_at DESC LIMIT 1
    `).get(userId, at, at, scope, scope, scope) as Record<string, unknown> | undefined;
  }
  return db.prepare(`
    SELECT id,user_id as userId,scope,reason,evidence,note,starts_at as startsAt,expires_at as expiresAt
    FROM account_suspensions
    WHERE user_id=? AND revoked_at IS NULL AND starts_at<=?
      AND (expires_at IS NULL OR expires_at>?)
    ORDER BY created_at DESC LIMIT 1
  `).get(userId, at, at) as Record<string, unknown> | undefined;
}

function registerSuspensionHook(app: FastifyInstance, db: Database.Database, currentUser: CurrentUser) {
  app.addHook('onRequest', async (request, reply) => {
    const path = pathOf(request);
    if (path === '/health' || path.endsWith('/health') || path.includes('/appeals') || path.includes('/logout')) return;
    // A suspended member can still inspect their own profile and submit an
    // appeal; all room, RTC, chat, report and admin operations stay blocked.
    if (request.method === 'GET' && path.endsWith('/profile')) return;
    let userId = '';
    try {
      userId = userIdentifier(currentUser(request));
    } catch {
      return;
    }
    if (!userId) return;

    let scope: string | undefined;
    if (path.includes('/rtc/')) scope = 'rtc';
    else if (path.includes('/messages') || path.includes('/direct-messages')) scope = 'chat';
    else if (path.includes('/pods') || path.includes('/matching')) scope = 'room';
    else if (path.includes('/admin') || path.includes('/reports')) scope = 'account';
    if (!scope) return;
    const suspension = activeSuspension(db, userId, scope);
    if (suspension) return reply.code(403).send({ error: 'account suspended', code: 'account_suspended', suspensionId: suspension.id, scope: suspension.scope, expiresAt: suspension.expiresAt ?? null });
  });
}

export function registerRooms(app: FastifyInstance, db: Database.Database, currentUser: CurrentUser) {
  const sessionsById = new Map<string, RtcSession>();
  const sessionsByUserPod = new Map<string, string>();
  const sessionsByConnection = new Map<string, string>();
  const sessionsByToken = new Map<string, string>();
  const reportRate = new Map<string, number[]>();
  let eventSequence = 0;
  const ttl = Math.max(1, Number(process.env.RTC_PRESENCE_TTL_MS ?? RTC_TTL_DEFAULT) || RTC_TTL_DEFAULT);

  const userIdFor = (request: FastifyRequest) => {
    try {
      return userIdentifier(currentUser(request));
    } catch {
      return '';
    }
  };
  const ensureUser = (userId: string) => {
    db.prepare('INSERT INTO users(id,name,created_at) VALUES (?,?,?) ON CONFLICT(id) DO NOTHING').run(userId, 'PunkPod member', now());
  };
  const isMember = (podId: string, userId: string) => Boolean(db.prepare('SELECT 1 FROM pod_members WHERE pod_id=? AND user_id=?').get(podId, userId));
  const isReviewer = (userId: string) => Boolean(db.prepare("SELECT 1 FROM users WHERE id=? AND role IN ('admin','reviewer','moderator')").get(userId));
  const access = (podId: string, userId: string): AccessResult | null => {
    const pod = db.prepare('SELECT pod_type as podType,capacity FROM pods WHERE id=?').get(podId) as { podType?: string; capacity?: number } | undefined;
    if (!pod) return null;
    if (!isMember(podId, userId)) return null;
    if (db.prepare("SELECT 1 FROM room_restrictions WHERE pod_id=? AND user_id=? AND expires_at > ?").get(podId, userId, now())) return null;
    const suspension = activeSuspension(db, userId, 'rtc');
    if (suspension) return null;
    const capacity = pod.podType === 'one_to_one' ? 2 : 6;
    return { podId, podType: pod.podType || 'study', capacity: Math.min(capacity, Number(pod.capacity) || capacity) };
  };

  const wake = (session: RtcSession) => {
    for (const waiter of session.waiters) waiter();
    session.waiters.clear();
  };
  const participantSessions = (podId: string, except?: string) => [...sessionsById.values()].filter(session => session.podId === podId && session.sessionId !== except);
  const broadcast = (podId: string, event: Omit<EventMessage, 'id' | 'podId' | 'createdAt'>, except?: string) => {
    const message: EventMessage = { ...event, id: ++eventSequence, podId, createdAt: now() };
    for (const session of participantSessions(podId, except)) {
      session.events.push(message);
      if (session.events.length > RTC_EVENT_LIMIT) session.events.splice(0, session.events.length - RTC_EVENT_LIMIT);
      wake(session);
    }
  };
  const removeSession = (session: RtcSession, reason: 'left' | 'expired' | 'replaced' = 'left') => {
    if (!sessionsById.has(session.sessionId)) return;
    sessionsById.delete(session.sessionId);
    sessionsByUserPod.delete(`${session.podId}:${session.userId}`);
    sessionsByConnection.delete(`${session.podId}:${session.connectionId}`);
    sessionsByToken.delete(session.token);
    wake(session);
    broadcast(session.podId, { type: 'participant.left', sessionId: session.sessionId, connectionId: session.connectionId, userId: session.userId, reason }, session.sessionId);
  };
  const removeUserSessions = (userId: string, podId?: string) => {
    for (const session of [...sessionsById.values()]) if (session.userId === userId && (!podId || session.podId === podId)) removeSession(session, 'replaced');
  };
  const cleanupExpired = () => {
    const cutoff = Date.now() - ttl;
    for (const session of [...sessionsById.values()]) if (session.lastSeen <= cutoff) removeSession(session, 'expired');
  };
  const cleanupTimer = setInterval(cleanupExpired, Math.max(5, Math.min(10_000, Math.floor(ttl / 2) || 1)));
  cleanupTimer.unref();

  const participants = (podId: string, except?: string) => participantSessions(podId, except).map(session => makeParticipant(db, session));
  const sessionCredentials = (request: FastifyRequest) => {
    const body = bodyOf(request);
    const query = queryOf(request);
    const headers = request.headers as Record<string, unknown>;
    const sessionId = text(body.sessionId || body.sessionID || query.sessionId || query.sessionID || headers['x-rtc-session-id'] || headers['x-session-id']);
    const authorization = text(headers.authorization);
    const bearer = authorization.toLowerCase().startsWith('bearer ') ? authorization.slice(7).trim() : '';
    const token = text(body.token || body.rtcToken || query.token || query.rtcToken || headers['x-rtc-token'] || bearer);
    return { sessionId, token };
  };
  const requireSession = (request: FastifyRequest, podId: string, reply: FastifyReply) => {
    cleanupExpired();
    const userId = userIdFor(request);
    const { sessionId, token } = sessionCredentials(request);
    if (!userId || !validSessionId(sessionId) || !validToken(token)) {
      reply.code(401).send({ error: 'valid RTC sessionId and token are required' });
      return null;
    }
    const session = sessionsById.get(sessionId);
    if (!session || session.podId !== podId || session.userId !== userId || !constantTimeEqual(session.token, token)) {
      reply.code(401).send({ error: 'RTC session is invalid or expired' });
      return null;
    }
    const allowed = access(podId, userId);
    if (!allowed) {
      removeSession(session, 'replaced');
      reply.code(403).send({ error: 'pod membership or room access is no longer active' });
      return null;
    }
    session.lastSeen = Date.now();
    return session;
  };
  const nextEvents = (session: RtcSession, after: number) => session.events.filter(event => event.id > after);
  const parseWait = (value: unknown) => Math.min(15_000, Math.max(0, Number.isFinite(Number(value)) ? Number(value) : 0));

  registerSuspensionHook(app, db, currentUser);

  addRoute(app, 'GET', '/rtc/config', async () => buildIceServers());

  const joinRtc: Handler = async (request, reply) => {
    cleanupExpired();
    const podId = text(paramsOf(request).id);
    const userId = userIdFor(request);
    const allowed = access(podId, userId);
    if (!userId) return reply.code(401).send({ error: 'authentication required' });
    if (!allowed) return reply.code(403).send({ error: 'pod membership, room access, and an active account are required' });
    const body = bodyOf(request);
    const requestedConnectionId = text(body.connectionId || body.connectionID);
    if (requestedConnectionId && !validConnectionId(requestedConnectionId)) return reply.code(400).send({ error: 'connectionId must be a short URL-safe identifier' });
    const key = `${podId}:${userId}`;
    const existingId = sessionsByUserPod.get(key);
    if (existingId) {
      const existing = sessionsById.get(existingId);
      if (existing && (!requestedConnectionId || existing.connectionId === requestedConnectionId)) {
        const suppliedToken = text(body.token || body.rtcToken);
        if (!suppliedToken || constantTimeEqual(existing.token, suppliedToken)) {
          existing.lastSeen = Date.now();
          return {
            podId,
            userId,
            sessionId: existing.sessionId,
            sessionID: existing.sessionId,
            connectionId: existing.connectionId,
            connectionID: existing.connectionId,
            token: existing.token,
            rtcToken: existing.token,
            expiresAt: new Date(existing.lastSeen + ttl).toISOString(),
            heartbeatIntervalMs: Math.max(1000, Math.floor(ttl / 3)),
            participants: participants(podId, existing.sessionId),
            reused: true
          };
        }
      }
      return reply.code(409).send({ error: 'this user already has an active RTC connection in the pod' });
    }
    if (participantSessions(podId).length >= allowed.capacity) return reply.code(409).send({ error: 'RTC room capacity reached' });
    const connectionId = requestedConnectionId || randomBytes(12).toString('base64url');
    if (sessionsByConnection.has(`${podId}:${connectionId}`) || [...sessionsById.values()].some(session => session.connectionId === connectionId)) return reply.code(409).send({ error: 'connectionId is already active' });
    const sessionId = randomBytes(18).toString('base64url');
    const token = randomBytes(32).toString('base64url');
    const session: RtcSession = {
      podId,
      userId,
      sessionId,
      connectionId,
      token,
      createdAt: now(),
      lastSeen: Date.now(),
      mediaStatus: 'offline',
      events: [],
      signalTimes: [],
      waiters: new Set()
    };
    sessionsById.set(sessionId, session);
    sessionsByUserPod.set(key, sessionId);
    sessionsByConnection.set(`${podId}:${connectionId}`, sessionId);
    sessionsByToken.set(token, sessionId);
    broadcast(podId, { type: 'participant.joined', ...makeParticipant(db, session) }, sessionId);
    return reply.code(201).send({
      podId,
      userId,
      sessionId,
      sessionID: sessionId,
      connectionId,
      connectionID: connectionId,
      token,
      rtcToken: token,
      expiresAt: new Date(session.lastSeen + ttl).toISOString(),
      heartbeatIntervalMs: Math.max(1000, Math.floor(ttl / 3)),
      participants: participants(podId, sessionId),
      presenceStatus: 'online',
      mediaStatus: 'offline'
    });
  };
  addRoute(app, 'POST', '/pods/:id/rtc/join', joinRtc);
  addRoute(app, 'POST', '/pods/:id/rtc', joinRtc);

  addRoute(app, 'POST', '/pods/:id/rtc/heartbeat', async (request, reply) => {
    const podId = text(paramsOf(request).id);
    const session = requireSession(request, podId, reply);
    if (!session) return;
    const mediaStatus = text(bodyOf(request).mediaStatus) as RtcSession['mediaStatus'];
    if (mediaStatus && ['offline', 'connecting', 'connected'].includes(mediaStatus) && session.mediaStatus !== mediaStatus) {
      session.mediaStatus = mediaStatus;
      broadcast(podId, { type: 'participant.updated', ...makeParticipant(db, session) }, session.sessionId);
    }
    return {
      ok: true,
      podId,
      sessionId: session.sessionId,
      expiresAt: new Date(session.lastSeen + ttl).toISOString(),
      heartbeatIntervalMs: Math.max(1000, Math.floor(ttl / 3)),
      participants: participants(podId, session.sessionId)
    };
  });

  addRoute(app, 'GET', '/pods/:id/rtc/events', async (request, reply) => {
    const podId = text(paramsOf(request).id);
    const session = requireSession(request, podId, reply);
    if (!session) return;
    const query = queryOf(request);
    const after = Math.max(0, Number.isFinite(Number(query.after || query.cursor)) ? Number(query.after || query.cursor) : 0);
    const waitMs = parseWait(query.waitMs || query.wait);
    let events = nextEvents(session, after);
    if (!events.length && waitMs > 0) {
      await new Promise<void>(resolve => {
        let wakeWaiter: () => void;
        const timer = setTimeout(() => { session.waiters.delete(wakeWaiter); resolve(); }, waitMs);
        wakeWaiter = () => { clearTimeout(timer); session.waiters.delete(wakeWaiter); resolve(); };
        session.waiters.add(wakeWaiter);
      });
      if (!sessionsById.has(session.sessionId)) return reply.code(401).send({ error: 'RTC session is invalid or expired' });
      session.lastSeen = Date.now();
      events = nextEvents(session, after);
    }
    const cursor = events.length ? events[events.length - 1].id : after;
    return {
      podId,
      sessionId: session.sessionId,
      events,
      cursor,
      nextCursor: cursor,
      participants: participants(podId, session.sessionId),
      presenceStatus: 'online',
      expiresAt: new Date(session.lastSeen + ttl).toISOString()
    };
  });

  addRoute(app, 'POST', '/pods/:id/rtc/signal', async (request, reply) => {
    const podId = text(paramsOf(request).id);
    const session = requireSession(request, podId, reply);
    if (!session) return;
    const body = bodyOf(request);
    const targetSessionId = text(body.toSessionId || body.toSessionID || body.recipientSessionId || body.recipientSessionID || body.targetSessionId || body.targetSessionID);
    const target = sessionsById.get(targetSessionId);
    if (!target || target.podId !== podId || target.sessionId === session.sessionId) return reply.code(404).send({ error: 'recipient session is no longer active' });
    const current = Date.now();
    session.signalTimes = session.signalTimes.filter(at => at > current - RTC_SIGNAL_WINDOW);
    if (session.signalTimes.length >= RTC_SIGNAL_LIMIT) return reply.code(429).send({ error: 'RTC signalling rate limit exceeded' });
    session.signalTimes.push(current);
    const supplied = body.signal && typeof body.signal === 'object' ? body.signal as Body : body;
    const kind = text(supplied.type || supplied.signalType || body.type).toLowerCase();
    const rawPayload = Object.prototype.hasOwnProperty.call(supplied, 'payload')
      ? supplied.payload
      : Object.prototype.hasOwnProperty.call(supplied, 'description')
        ? supplied.description
        : (kind === 'ice-candidate' || kind === 'candidate' || kind === 'ice' ? supplied.candidate : supplied);
    let payload: Record<string, unknown>;
    if (kind === 'offer' || kind === 'answer') {
      if (!rawPayload || typeof rawPayload !== 'object') return reply.code(400).send({ error: 'SDP offer/answer payload is required' });
      const candidate = rawPayload as Body;
      const sdp = text(candidate.sdp);
      if (!sdp || sdp.length > 131_072 || !/^v=0(?:\r?\n|$)/.test(sdp)) return reply.code(400).send({ error: 'SDP is missing or exceeds the bounded size' });
      payload = { type: kind, sdp };
    } else if (kind === 'ice-candidate' || kind === 'candidate' || kind === 'ice') {
      if (rawPayload === null) payload = { candidate: null };
      else if (typeof rawPayload === 'string') payload = { candidate: rawPayload };
      else if (!rawPayload || typeof rawPayload !== 'object') return reply.code(400).send({ error: 'ICE candidate payload is required' });
      else {
        const candidate = rawPayload as Body;
        if (!Object.prototype.hasOwnProperty.call(candidate, 'candidate')) return reply.code(400).send({ error: 'ICE candidate field is required' });
        const value = candidate.candidate;
        if (value !== null && (typeof value !== 'string' || !value || value.length > 8192)) return reply.code(400).send({ error: 'ICE candidate is missing or exceeds the bounded size' });
        const sdpMid = candidate.sdpMid;
        const sdpMLineIndex = candidate.sdpMLineIndex;
        if (sdpMid !== undefined && sdpMid !== null && (typeof sdpMid !== 'string' || sdpMid.length > 128)) return reply.code(400).send({ error: 'invalid ICE sdpMid' });
        if (sdpMLineIndex !== undefined && sdpMLineIndex !== null && (!Number.isInteger(sdpMLineIndex) || Number(sdpMLineIndex) < 0 || Number(sdpMLineIndex) > 100)) return reply.code(400).send({ error: 'invalid ICE sdpMLineIndex' });
        payload = { candidate: value ?? null };
        if (sdpMid !== undefined) payload.sdpMid = sdpMid;
        if (sdpMLineIndex !== undefined) payload.sdpMLineIndex = sdpMLineIndex;
        if (candidate.usernameFragment !== undefined) {
          if (typeof candidate.usernameFragment !== 'string' || candidate.usernameFragment.length > 256) return reply.code(400).send({ error: 'invalid ICE usernameFragment' });
          payload.usernameFragment = candidate.usernameFragment;
        }
      }
    } else {
      return reply.code(400).send({ error: 'signal type must be offer, answer, or ice-candidate' });
    }
    if (jsonLength(payload) > 140_000) return reply.code(400).send({ error: 'signal payload is too large' });
    const event: EventMessage = {
      id: ++eventSequence,
      type: 'signal',
      podId,
      createdAt: now(),
      fromSessionId: session.sessionId,
      fromUserId: session.userId,
      toSessionId: target.sessionId,
      signalType: kind === 'candidate' || kind === 'ice' ? 'ice-candidate' : kind,
      payload
    };
    target.events.push(event);
    if (target.events.length > RTC_EVENT_LIMIT) target.events.splice(0, target.events.length - RTC_EVENT_LIMIT);
    wake(target);
    return reply.code(201).send({ delivered: true, eventId: event.id, podId, fromSessionId: session.sessionId, toSessionId: target.sessionId, signalType: event.signalType, signal: { type: event.signalType, payload } });
  });

  addRoute(app, 'POST', '/pods/:id/rtc/leave', async (request, reply) => {
    const podId = text(paramsOf(request).id);
    const session = requireSession(request, podId, reply);
    if (!session) return;
    removeSession(session, 'left');
    return { left: true, podId, sessionId: session.sessionId };
  });

  const reportRows = (rows: Array<Record<string, unknown>>) => rows.map(row => ({
    id: row.id,
    reporterId: row.reporterId,
    reportedUserId: row.reportedUserId,
    podId: row.podId,
    messageId: row.messageId,
    reason: row.reason,
    details: row.details ?? null,
    status: row.status,
    decisionNote: row.decisionNote ?? null,
    decidedBy: row.decidedBy ?? null,
    decidedAt: row.decidedAt ?? null,
    createdAt: row.createdAt
  }));
  const reportSelect = `SELECT id,reporter_id as reporterId,reported_user_id as reportedUserId,pod_id as podId,message_id as messageId,reason,details,status,decision_note as decisionNote,decided_by as decidedBy,decided_at as decidedAt,created_at as createdAt FROM reports`;

  addRoute(app, 'POST', '/reports', async (request, reply) => {
    const reporterId = userIdFor(request);
    const body = bodyOf(request);
    const podId = text(body.podId) || null;
    const reportedUserId = text(body.reportedUserId || body.reportedUserID) || null;
    const messageId = text(body.messageId) || null;
    const reason = text(body.reason || body.category).toLowerCase();
    const details = text(body.details || body.detail || body.note);
    const idempotencyKey = text((request.headers as Record<string, unknown>)['idempotency-key'] || body.idempotencyKey);
    const acceptedReasons = new Set(['harassment', 'abusive language', 'abuse', 'spam', 'impersonation', 'unsafe', 'other']);
    if (!reporterId) return reply.code(401).send({ error: 'authentication required' });
    if (!reason || reason.length > 100 || !acceptedReasons.has(reason) || details.length > 2000 || idempotencyKey.length > 256 || (!reportedUserId && !messageId)) return reply.code(400).send({ error: 'a valid reason, details, and a reported user or message are required' });
    if (reportedUserId === reporterId) return reply.code(400).send({ error: 'you cannot report yourself' });
    if (!podId) return reply.code(400).send({ error: 'podId is required for a room-scoped report' });
    if (!isMember(podId, reporterId)) return reply.code(403).send({ error: 'join the pod first' });
    if (reportedUserId && !isMember(podId, reportedUserId)) return reply.code(400).send({ error: 'reported user must be a member of the room' });
    if (reason === 'other' && !details) return reply.code(400).send({ error: 'details are required for an other report reason' });
    if (messageId) {
      const message = db.prepare('SELECT user_id as userId,pod_id as podId FROM room_messages WHERE id=?').get(messageId) as { userId?: string; podId?: string } | undefined;
      if (!message || message.podId !== podId || (reportedUserId && message.userId !== reportedUserId)) return reply.code(400).send({ error: 'message is not in the selected room or target' });
      if (message.userId === reporterId) return reply.code(400).send({ error: 'you cannot report yourself' });
    }
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const duplicate = idempotencyKey
      ? db.prepare(`${reportSelect} WHERE reporter_id=? AND idempotency_key=? LIMIT 1`).get(reporterId, idempotencyKey) as Record<string, unknown> | undefined
      : db.prepare(`${reportSelect} WHERE reporter_id=? AND pod_id IS ? AND reported_user_id IS ? AND message_id IS ? AND reason=? AND created_at>=? LIMIT 1`).get(reporterId, podId, reportedUserId, messageId, reason, since) as Record<string, unknown> | undefined;
    if (duplicate) return reply.code(200).send({ ...reportRows([duplicate])[0], deduplicated: true });
    const timestamps = (reportRate.get(reporterId) || []).filter(at => at > Date.now() - REPORT_WINDOW);
    if (timestamps.length >= REPORT_LIMIT) return reply.code(429).send({ error: 'report rate limit exceeded' });
    reportRate.set(reporterId, [...timestamps, Date.now()]);
    ensureUser(reporterId);
    const report = { id: makeId(), reporterId, reportedUserId, podId, messageId, reason, details: details || null, status: 'open', createdAt: now() };
    try {
      db.prepare('INSERT INTO reports(id,reporter_id,reported_user_id,pod_id,message_id,reason,details,idempotency_key,created_at) VALUES (?,?,?,?,?,?,?,?,?)').run(report.id, reporterId, reportedUserId, podId, messageId, reason, report.details, idempotencyKey || null, report.createdAt);
    } catch (error) {
      if (idempotencyKey) {
        const existing = db.prepare(`${reportSelect} WHERE reporter_id=? AND idempotency_key=? LIMIT 1`).get(reporterId, idempotencyKey) as Record<string, unknown> | undefined;
        if (existing) return reply.code(200).send({ ...reportRows([existing])[0], deduplicated: true });
      }
      throw error;
    }
    return reply.code(201).send(report);
  });

  addRoute(app, 'GET', '/reports/mine', async (request, reply) => {
    const userId = userIdFor(request);
    if (!userId) return reply.code(401).send({ error: 'authentication required' });
    // Deliberately omit reporter/target IDs from a member's private view. The
    // moderation team receives those fields only through /admin/reports.
    return db.prepare('SELECT id,pod_id as podId,message_id as messageId,reason,details,status,decision_note as decisionNote,decided_at as decidedAt,created_at as createdAt FROM reports WHERE reporter_id=? ORDER BY created_at DESC').all(userId);
  });

  addRoute(app, 'GET', '/admin/reports', async (request, reply) => {
    const userId = userIdFor(request);
    if (!isReviewer(userId)) return reply.code(403).send({ error: 'reviewer role required' });
    return reportRows(db.prepare(`${reportSelect} ORDER BY created_at DESC`).all() as Array<Record<string, unknown>>);
  });

  addRoute(app, 'GET', '/admin/moderation/audit', async (request, reply) => {
    const userId = userIdFor(request);
    if (!isReviewer(userId)) return reply.code(403).send({ error: 'reviewer role required' });
    return db.prepare('SELECT id,report_id as reportId,actor_id as actorId,decision,note,created_at as createdAt FROM moderation_actions ORDER BY created_at DESC').all();
  });

  const decideReport: Handler = async (request, reply) => {
    const adminId = userIdFor(request);
    if (!isReviewer(adminId)) return reply.code(403).send({ error: 'reviewer role required' });
    const reportId = text(paramsOf(request).id);
    const body = bodyOf(request);
    const decision = text(body.decision).toLowerCase();
    if (!['dismissed', 'restricted', 'removed'].includes(decision)) return reply.code(400).send({ error: 'decision must be dismissed, restricted, or removed' });
    const note = text(body.note || body.decisionNote);
    if (note.length > 2000) return reply.code(400).send({ error: 'note must be at most 2000 characters' });
    const report = db.prepare('SELECT * FROM reports WHERE id=?').get(reportId) as Record<string, unknown> | undefined;
    if (!report) return reply.code(404).send({ error: 'report not found' });
    if (report.status !== 'open') {
      if (report.status === decision) return { id: reportId, status: decision, decidedBy: report.decided_by ?? report.decidedBy, decidedAt: report.decided_at ?? report.decidedAt, idempotent: true };
      return reply.code(409).send({ error: 'report has already been decided' });
    }
    let durationDays: number | null = null;
    if (decision === 'restricted') {
      durationDays = Number(body.durationDays ?? 7);
      if (!Number.isInteger(durationDays) || durationDays < 1 || durationDays > 30) return reply.code(400).send({ error: 'durationDays must be 1 to 30' });
      if (!report.pod_id || !report.reported_user_id) return reply.code(400).send({ error: 'restricted decisions require a reported room member' });
    }
    ensureUser(adminId);
    const decidedAt = now();
    const tx = db.transaction(() => {
      db.prepare('UPDATE reports SET status=?,decision_note=?,decided_by=?,decided_at=? WHERE id=? AND status=\'open\'').run(decision, note || null, adminId, decidedAt, reportId);
      db.prepare('INSERT INTO moderation_actions(id,report_id,actor_id,decision,note,created_at) VALUES (?,?,?,?,?,?)').run(makeId(), reportId, adminId, decision, note || null, decidedAt);
      if (decision === 'restricted') {
        const expiresAt = new Date(Date.now() + (durationDays as number) * 86400000).toISOString();
        db.prepare(`INSERT INTO room_restrictions(id,pod_id,user_id,expires_at,reason,created_by,created_at)
          VALUES (?,?,?,?,?,?,?)
          ON CONFLICT(pod_id,user_id) DO UPDATE SET expires_at=excluded.expires_at,reason=excluded.reason,created_by=excluded.created_by,created_at=excluded.created_at`).run(makeId(), report.pod_id, report.reported_user_id, expiresAt, note || String(report.reason), adminId, decidedAt);
        removeUserSessions(String(report.reported_user_id), String(report.pod_id));
      }
      if (decision === 'removed' && report.pod_id && report.reported_user_id) {
        db.prepare('DELETE FROM pod_members WHERE pod_id=? AND user_id=?').run(report.pod_id, report.reported_user_id);
        removeUserSessions(String(report.reported_user_id), String(report.pod_id));
      }
    });
    tx();
    return { id: reportId, status: decision, decidedBy: adminId, decidedAt, ...(durationDays ? { durationDays } : {}) };
  };
  addRoute(app, 'PATCH', '/admin/reports/:id', decideReport);
  addRoute(app, 'POST', '/admin/reports/:id/decision', decideReport);

  const suspensionResponse = (row: Record<string, unknown>, includePrivate = true) => ({
    id: row.id,
    userId: row.userId ?? row.user_id,
    scope: row.scope,
    reason: row.reason,
    ...(includePrivate ? { evidence: row.evidence ?? null, note: row.note ?? null, createdBy: row.createdBy ?? row.created_by } : {}),
    startsAt: row.startsAt ?? row.starts_at,
    expiresAt: row.expiresAt ?? row.expires_at,
    revokedAt: row.revokedAt ?? row.revoked_at,
    createdAt: row.createdAt ?? row.created_at,
    active: !(row.revokedAt ?? row.revoked_at) && (!(row.expiresAt ?? row.expires_at) || String(row.expiresAt ?? row.expires_at) > now()),
    banned: !(row.revokedAt ?? row.revoked_at) && !(row.expiresAt ?? row.expires_at)
  });
  const createSuspension: Handler = async (request, reply) => {
    const adminId = userIdFor(request);
    if (!isReviewer(adminId)) return reply.code(403).send({ error: 'reviewer role required' });
    const body = bodyOf(request);
    const targetUserId = text(paramsOf(request).userId || paramsOf(request).id || body.userId);
    const scope = text(body.scope, 'account').toLowerCase() === 'all' ? 'account' : text(body.scope, 'account').toLowerCase();
    const reason = text(body.reason);
    const evidence = text(body.evidence);
    const note = text(body.note);
    if (!targetUserId || targetUserId === adminId) return reply.code(400).send({ error: 'a different target user is required' });
    if (!['account', 'rtc', 'chat', 'room'].includes(scope)) return reply.code(400).send({ error: 'scope must be account, rtc, chat, or room' });
    if (!reason || reason.length > 500 || evidence.length > 4000 || note.length > 2000) return reply.code(400).send({ error: 'reason is required and evidence/note have bounded lengths' });
    if (!db.prepare('SELECT 1 FROM users WHERE id=?').get(targetUserId)) return reply.code(404).send({ error: 'user not found' });
    const permanent = body.permanent === true || body.banned === true || text(body.action).toLowerCase() === 'ban';
    let expiresAt: string | null = null;
    if (!permanent) {
      const durationDays = Number(body.durationDays ?? 7);
      if (!Number.isInteger(durationDays) || durationDays < 1 || durationDays > 365) return reply.code(400).send({ error: 'durationDays must be 1 to 365' });
      expiresAt = new Date(Date.now() + durationDays * 86400000).toISOString();
    }
    ensureUser(adminId);
    const row = { id: makeId(), userId: targetUserId, scope, reason, evidence: evidence || null, note: note || null, startsAt: now(), expiresAt, revokedAt: null, createdBy: adminId, createdAt: now() };
    const suspend = db.transaction(() => {
      db.prepare('INSERT INTO account_suspensions(id,user_id,scope,reason,evidence,note,starts_at,expires_at,revoked_at,created_by,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)').run(row.id, row.userId, row.scope, row.reason, row.evidence, row.note, row.startsAt, row.expiresAt, row.revokedAt, row.createdBy, row.createdAt);
      // Auth sessions are revocable capabilities, not durable media state.
      // Revoke them for account bans/suspensions when the auth migration is
      // present; room/RTC scopes intentionally leave account login usable.
      const authSessionsAvailable = Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='auth_sessions'").get());
      if (scope === 'account' && authSessionsAvailable) db.prepare('UPDATE auth_sessions SET revoked_at=COALESCE(revoked_at,?) WHERE user_id=?').run(row.startsAt, targetUserId);
    });
    suspend();
    if (scope === 'account' || scope === 'rtc') removeUserSessions(targetUserId);
    return reply.code(201).send(suspensionResponse(row));
  };
  for (const routePath of ['/admin/users/:userId/suspension', '/admin/users/:userId/suspensions', '/admin/users/:userId/suspend', '/admin/users/:userId/ban', '/admin/accounts/:userId/suspension', '/admin/accounts/:userId/ban', '/admin/suspensions']) addRoute(app, 'POST', routePath, createSuspension);

  addRoute(app, 'GET', '/admin/suspensions', async (request, reply) => {
    const adminId = userIdFor(request);
    if (!isReviewer(adminId)) return reply.code(403).send({ error: 'reviewer role required' });
    const rows = db.prepare(`SELECT id,user_id as userId,scope,reason,evidence,note,starts_at as startsAt,expires_at as expiresAt,revoked_at as revokedAt,created_by as createdBy,created_at as createdAt FROM account_suspensions ORDER BY created_at DESC`).all() as Array<Record<string, unknown>>;
    return rows.map(row => suspensionResponse(row));
  });
  addRoute(app, 'GET', '/admin/users/:userId/suspensions', async (request, reply) => {
    const adminId = userIdFor(request);
    if (!isReviewer(adminId)) return reply.code(403).send({ error: 'reviewer role required' });
    const userId = text(paramsOf(request).userId);
    const rows = db.prepare(`SELECT id,user_id as userId,scope,reason,evidence,note,starts_at as startsAt,expires_at as expiresAt,revoked_at as revokedAt,created_by as createdBy,created_at as createdAt FROM account_suspensions WHERE user_id=? ORDER BY created_at DESC`).all(userId) as Array<Record<string, unknown>>;
    return rows.map(row => suspensionResponse(row));
  });
  addRoute(app, 'GET', '/admin/users/:userId/suspension', async (request, reply) => {
    const adminId = userIdFor(request);
    if (!isReviewer(adminId)) return reply.code(403).send({ error: 'reviewer role required' });
    const userId = text(paramsOf(request).userId);
    const row = db.prepare(`SELECT id,user_id as userId,scope,reason,evidence,note,starts_at as startsAt,expires_at as expiresAt,revoked_at as revokedAt,created_by as createdBy,created_at as createdAt FROM account_suspensions WHERE user_id=? ORDER BY created_at DESC LIMIT 1`).get(userId) as Record<string, unknown> | undefined;
    return row ? suspensionResponse(row) : reply.code(404).send({ error: 'suspension not found' });
  });
  const revokeSuspension: Handler = async (request, reply) => {
    const adminId = userIdFor(request);
    if (!isReviewer(adminId)) return reply.code(403).send({ error: 'reviewer role required' });
    const suspensionId = text(paramsOf(request).id);
    const result = db.prepare('UPDATE account_suspensions SET revoked_at=COALESCE(revoked_at,?) WHERE id=?').run(now(), suspensionId);
    if (!result.changes) return reply.code(404).send({ error: 'suspension not found' });
    return { id: suspensionId, revoked: true };
  };
  addRoute(app, 'DELETE', '/admin/suspensions/:id', revokeSuspension);
  addRoute(app, 'POST', '/admin/suspensions/:id/revoke', revokeSuspension);
  addRoute(app, 'PATCH', '/admin/suspensions/:id', revokeSuspension);

  addRoute(app, 'POST', '/appeals', async (request, reply) => {
    const userId = userIdFor(request);
    if (!userId) return reply.code(401).send({ error: 'authentication required' });
    const body = bodyOf(request);
    const suspensionId = text(body.suspensionId || body.suspensionID || paramsOf(request).suspensionId || paramsOf(request).id);
    const reason = text(body.reason || body.details);
    if (!suspensionId || !reason || reason.length > 2000) return reply.code(400).send({ error: 'suspensionId and a bounded appeal reason are required' });
    const suspension = db.prepare('SELECT id,user_id as userId FROM account_suspensions WHERE id=? AND user_id=?').get(suspensionId, userId) as { id?: string; userId?: string } | undefined;
    if (!suspension) return reply.code(404).send({ error: 'suspension not found' });
    const existing = db.prepare("SELECT id,status,created_at as createdAt FROM moderation_appeals WHERE suspension_id=? AND user_id=? AND status='open'").get(suspensionId, userId) as { id?: string; status?: string; createdAt?: string } | undefined;
    if (existing) return reply.code(200).send({ id: existing.id, suspensionId, status: existing.status, createdAt: existing.createdAt, deduplicated: true });
    const appeal = { id: makeId(), suspensionId, userId, reason, status: 'open', createdAt: now() };
    db.prepare('INSERT INTO moderation_appeals(id,suspension_id,user_id,reason,status,created_at) VALUES (?,?,?,?,?,?)').run(appeal.id, appeal.suspensionId, appeal.userId, appeal.reason, appeal.status, appeal.createdAt);
    return reply.code(201).send(appeal);
  });
  addRoute(app, 'POST', '/appeals/:suspensionId', async (request, reply) => {
    const userId = userIdFor(request);
    if (!userId) return reply.code(401).send({ error: 'authentication required' });
    const body = bodyOf(request);
    const suspensionId = text(paramsOf(request).suspensionId);
    const reason = text(body.reason || body.details);
    if (!suspensionId || !reason || reason.length > 2000) return reply.code(400).send({ error: 'suspensionId and a bounded appeal reason are required' });
    const suspension = db.prepare('SELECT id,user_id as userId FROM account_suspensions WHERE id=? AND user_id=?').get(suspensionId, userId) as { id?: string; userId?: string } | undefined;
    if (!suspension) return reply.code(404).send({ error: 'suspension not found' });
    const existing = db.prepare("SELECT id,status,created_at as createdAt FROM moderation_appeals WHERE suspension_id=? AND user_id=? AND status='open'").get(suspensionId, userId) as { id?: string; status?: string; createdAt?: string } | undefined;
    if (existing) return reply.code(200).send({ id: existing.id, suspensionId, status: existing.status, createdAt: existing.createdAt, deduplicated: true });
    const appeal = { id: makeId(), suspensionId, userId, reason, status: 'open', createdAt: now() };
    db.prepare('INSERT INTO moderation_appeals(id,suspension_id,user_id,reason,status,created_at) VALUES (?,?,?,?,?,?)').run(appeal.id, appeal.suspensionId, appeal.userId, appeal.reason, appeal.status, appeal.createdAt);
    return reply.code(201).send(appeal);
  });
  addRoute(app, 'GET', '/appeals/mine', async request => {
    const userId = userIdFor(request);
    return db.prepare('SELECT id,suspension_id as suspensionId,reason,status,decision_note as decisionNote,decided_at as decidedAt,created_at as createdAt FROM moderation_appeals WHERE user_id=? ORDER BY created_at DESC').all(userId);
  });
  addRoute(app, 'GET', '/appeals', async (request, reply) => {
    const userId = userIdFor(request);
    if (!userId) return reply.code(401).send({ error: 'authentication required' });
    return db.prepare('SELECT id,suspension_id as suspensionId,reason,status,decision_note as decisionNote,decided_at as decidedAt,created_at as createdAt FROM moderation_appeals WHERE user_id=? ORDER BY created_at DESC').all(userId);
  });
  addRoute(app, 'GET', '/admin/appeals', async (request, reply) => {
    const adminId = userIdFor(request);
    if (!isReviewer(adminId)) return reply.code(403).send({ error: 'reviewer role required' });
    return db.prepare(`SELECT a.id,a.suspension_id as suspensionId,a.user_id as userId,a.reason,a.status,a.decision_note as decisionNote,a.decided_by as decidedBy,a.decided_at as decidedAt,a.created_at as createdAt,s.scope,s.reason as suspensionReason,s.evidence,s.note,s.expires_at as suspensionExpiresAt FROM moderation_appeals a JOIN account_suspensions s ON s.id=a.suspension_id ORDER BY a.created_at DESC`).all();
  });
  const decideAppeal: Handler = async (request, reply) => {
    const adminId = userIdFor(request);
    if (!isReviewer(adminId)) return reply.code(403).send({ error: 'reviewer role required' });
    const appealId = text(paramsOf(request).id);
    const body = bodyOf(request);
    const decision = text(body.decision).toLowerCase();
    const note = text(body.note || body.decisionNote);
    if (!['approved', 'denied', 'dismissed'].includes(decision) || note.length > 2000) return reply.code(400).send({ error: 'decision must be approved, denied, or dismissed' });
    const appeal = db.prepare('SELECT * FROM moderation_appeals WHERE id=?').get(appealId) as Record<string, unknown> | undefined;
    if (!appeal) return reply.code(404).send({ error: 'appeal not found' });
    if (appeal.status !== 'open') return reply.code(409).send({ error: 'appeal has already been decided' });
    const decidedAt = now();
    const tx = db.transaction(() => {
      db.prepare('UPDATE moderation_appeals SET status=?,decision_note=?,decided_by=?,decided_at=? WHERE id=? AND status=\'open\'').run(decision, note || null, adminId, decidedAt, appealId);
      if (decision === 'approved') db.prepare('UPDATE account_suspensions SET revoked_at=COALESCE(revoked_at,?) WHERE id=?').run(decidedAt, appeal.suspension_id);
    });
    tx();
    if (decision === 'approved') removeUserSessions(String(appeal.user_id));
    return { id: appealId, status: decision, decidedBy: adminId, decidedAt };
  };
  addRoute(app, 'PATCH', '/admin/appeals/:id', decideAppeal);
  addRoute(app, 'POST', '/admin/appeals/:id/decision', decideAppeal);
  addRoute(app, 'PATCH', '/admin/appeals/:id/decision', decideAppeal);

  app.addHook('onClose', async () => {
    clearInterval(cleanupTimer);
    for (const session of sessionsById.values()) wake(session);
    sessionsById.clear();
    sessionsByUserPod.clear();
    sessionsByConnection.clear();
    sessionsByToken.clear();
  });
}

export const RTC_LIMITS = Object.freeze({ ttlDefaultMs: RTC_TTL_DEFAULT, maxSignalBytes: 140_000, maxSdpBytes: 131_072, maxIceBytes: 8192, signalPerMinute: RTC_SIGNAL_LIMIT });
