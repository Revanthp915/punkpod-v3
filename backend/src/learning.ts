import type { FastifyInstance, FastifyRequest } from 'fastify';
import type Database from 'better-sqlite3';
import { id, now } from './db.js';
import { CURRICULUM_SEEDS, LEARNING_RELATIONSHIPS, LEARNING_SEEDS, type LearningSeed } from './learning-data.js';

type Body = Record<string, unknown>;
type EnsureUser = (userId: string) => void;
type CurrentUser = (request: FastifyRequest) => string;

const text = (value: unknown, fallback = '') => typeof value === 'string' ? value.trim() : fallback;
const parseJson = <T>(value: unknown, fallback: T): T => {
  try {
    if (typeof value === 'string') return JSON.parse(value) as T;
    return (value as T) ?? fallback;
  } catch {
    return fallback;
  }
};
const bodyOf = (request: { body: unknown }) => request.body && typeof request.body === 'object' ? request.body as Body : {};
const arrayOfStrings = (value: unknown, max = 20) => Array.isArray(value)
  ? [...new Set(value.filter(item => typeof item === 'string').map(item => item.trim()).filter(Boolean))].slice(0, max)
  : [];

export const SUPPORTED_LEARNING_LANGUAGES = ['English', 'Telugu', 'Hindi', 'Tamil', 'Malayalam', 'Kannada', 'Bengali', 'Marathi', 'Other'];
export const STUDY_STYLES = ['quiet-co-study', 'discussion', 'revision', 'exam-practice', 'collaborative-learning'];
export const SESSION_GOALS = ['quiet co-study', 'discussion', 'revision', 'exam practice', 'collaborative learning'];

function sourceValues(seed: LearningSeed) {
  return [
    seed.authority ?? null,
    seed.url ?? null,
    seed.verificationStatus ?? 'unverified-starter',
    seed.lastReviewedAt ?? null,
  ];
}

export function seedLearningTaxonomy(db: Database.Database): void {
  const insertNode = db.prepare(`
    INSERT OR IGNORE INTO taxonomy_nodes(
      id,slug,canonical_name,display_name,aliases,entity_type,parent_id,metadata,
      source_authority,source_url,verification_status,last_reviewed_at,status
    ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)
  `);
  const transaction = db.transaction(() => {
    for (const seed of LEARNING_SEEDS) {
      insertNode.run(
        seed.slug,
        seed.slug,
        seed.name,
        seed.name,
        JSON.stringify(seed.aliases ?? []),
        seed.type,
        seed.parentSlug ?? null,
        JSON.stringify(seed.metadata ?? {}),
        ...sourceValues(seed),
        'active',
      );
    }
    const insertRelationship = db.prepare(`
      INSERT OR IGNORE INTO taxonomy_relationships(from_node_id,to_node_id,relationship_type,metadata)
      VALUES (?,?,?,?)
    `);
    for (const relationship of LEARNING_RELATIONSHIPS) {
      insertRelationship.run(relationship.from, relationship.to, relationship.type, JSON.stringify(relationship.metadata ?? {}));
    }
    const insertCurriculum = db.prepare(`
      INSERT OR IGNORE INTO curriculum_versions(
        id,node_id,version_name,academic_level,metadata,source_authority,source_url,
        verification_status,last_reviewed_at,status
      ) VALUES (?,?,?,?,?,?,?,?,?,?)
    `);
    for (const curriculum of CURRICULUM_SEEDS) {
      insertCurriculum.run(
        curriculum.id,
        curriculum.node,
        curriculum.versionName,
        curriculum.academicLevel,
        '{}',
        curriculum.source.authority ?? null,
        curriculum.source.url ?? null,
        curriculum.source.verificationStatus ?? 'unverified-starter',
        curriculum.source.lastReviewedAt ?? null,
        'active',
      );
    }
  });
  transaction();
}

type TaxonomyRow = {
  id: string;
  slug: string;
  canonicalName: string;
  displayName: string;
  aliases: string;
  entityType: string;
  parentId: string | null;
  metadata: string;
  sourceAuthority: string | null;
  sourceUrl: string | null;
  verificationStatus: string;
  lastReviewedAt: string | null;
  status: string;
};

function taxonomyPath(db: Database.Database, nodeId: string): Array<{ id: string; slug: string; displayName: string; entityType: string }> {
  const rows: Array<{ id: string; slug: string; displayName: string; entityType: string }> = [];
  const seen = new Set<string>();
  let current = db.prepare('SELECT id,slug,display_name as displayName,entity_type as entityType,parent_id as parentId FROM taxonomy_nodes WHERE id=?').get(nodeId) as (TaxonomyRow & { parentId: string | null }) | undefined;
  while (current && !seen.has(current.id)) {
    seen.add(current.id);
    rows.unshift({ id: current.id, slug: current.slug, displayName: current.displayName, entityType: current.entityType });
    if (!current.parentId) break;
    current = db.prepare('SELECT id,slug,display_name as displayName,entity_type as entityType,parent_id as parentId FROM taxonomy_nodes WHERE id=?').get(current.parentId) as (TaxonomyRow & { parentId: string | null }) | undefined;
  }
  return rows;
}

export function taxonomyNode(db: Database.Database, nodeId: string | null | undefined) {
  if (!nodeId) return null;
  const row = db.prepare(`
    SELECT id,slug,canonical_name as canonicalName,display_name as displayName,
           aliases,entity_type as entityType,parent_id as parentId,metadata,
           source_authority as sourceAuthority,source_url as sourceUrl,
           verification_status as verificationStatus,last_reviewed_at as lastReviewedAt,status
    FROM taxonomy_nodes WHERE id=? OR slug=? LIMIT 1
  `).get(nodeId, nodeId) as TaxonomyRow | undefined;
  if (!row) return null;
  return {
    id: row.id,
    slug: row.slug,
    canonicalName: row.canonicalName,
    displayName: row.displayName,
    aliases: parseJson<string[]>(row.aliases, []),
    entityType: row.entityType,
    parentId: row.parentId,
    metadata: parseJson<Record<string, unknown>>(row.metadata, {}),
    sourceAuthority: row.sourceAuthority,
    sourceUrl: row.sourceUrl,
    verificationStatus: row.verificationStatus,
    lastReviewedAt: row.lastReviewedAt,
    status: row.status,
    path: taxonomyPath(db, row.id),
  };
}

function taxonomyRows(db: Database.Database, query: { q?: string; parentId?: string; entityType?: string; limit?: number; includeArchived?: boolean }) {
  const q = text(query.q).toLowerCase();
  const parentId = text(query.parentId);
  const entityType = text(query.entityType).toLowerCase();
  const limit = Math.min(500, Math.max(1, Number(query.limit) || 200));
  const activeClause = query.includeArchived ? '' : "AND status='active'";
  const rows = db.prepare(`
    SELECT id,slug,canonical_name as canonicalName,display_name as displayName,
           aliases,entity_type as entityType,parent_id as parentId,metadata,
           source_authority as sourceAuthority,source_url as sourceUrl,
           verification_status as verificationStatus,last_reviewed_at as lastReviewedAt,status
    FROM taxonomy_nodes
    WHERE (? = '' OR parent_id = ?)
      AND (? = '' OR lower(entity_type) = ?)
      ${activeClause}
      AND (? = '' OR lower(canonical_name || ' ' || display_name || ' ' || aliases || ' ' || slug) LIKE ?)
    ORDER BY CASE WHEN lower(display_name)=? THEN 0 ELSE 1 END, display_name
    LIMIT ?
  `).all(parentId, parentId, entityType, entityType, q, `%${q}%`, q, limit) as TaxonomyRow[];
  return rows.map(row => taxonomyNode(db, row.id));
}

function validNode(db: Database.Database, nodeId: unknown): string | null {
  const value = text(nodeId);
  if (!value) return null;
  const row = db.prepare("SELECT id FROM taxonomy_nodes WHERE (id=? OR slug=?) AND status='active'").get(value, value) as { id: string } | undefined;
  return row?.id ?? null;
}

function profileLanguages(value: unknown): string[] {
  const values = arrayOfStrings(value, 5);
  const valid = values.filter(language => SUPPORTED_LEARNING_LANGUAGES.includes(language) || language === 'Other');
  return valid.length ? valid : ['English'];
}

function profileStudyStyle(value: unknown): string {
  const candidate = text(value, STUDY_STYLES[0]);
  return STUDY_STYLES.includes(candidate) ? candidate : STUDY_STYLES[0];
}

function profileGoal(value: unknown): string {
  const candidate = text(value, SESSION_GOALS[0]);
  return SESSION_GOALS.includes(candidate) ? candidate : SESSION_GOALS[0];
}

function profileRow(db: Database.Database, userId: string, profileId: string) {
  return db.prepare(`
    SELECT id,user_id as userId,profile_name as profileName,pathway_node_id as pathwayNodeId,
           programme_node_id as programmeNodeId,stage_node_id as stageNodeId,
           specialisation_node_id as specialisationNodeId,primary_subject_id as primarySubjectId,
           academic_year as academicYear,academic_term as academicTerm,
           language_preferences as languagePreferences,study_style as studyStyle,
           session_goal as sessionGoal,metadata,is_default as isDefault,
           onboarding_complete as onboardingComplete,created_at as createdAt,updated_at as updatedAt
    FROM learning_profiles WHERE id=? AND user_id=?
  `).get(profileId, userId) as {
    id: string;
    userId: string;
    profileName: string;
    pathwayNodeId: string | null;
    programmeNodeId: string | null;
    stageNodeId: string | null;
    specialisationNodeId: string | null;
    primarySubjectId: string | null;
    academicYear: string | null;
    academicTerm: string | null;
    languagePreferences: string;
    studyStyle: string;
    sessionGoal: string;
    metadata: string;
    isDefault: number;
    onboardingComplete: number;
    createdAt: string;
    updatedAt: string;
  } | undefined;
}

function profileResponse(db: Database.Database, row: NonNullable<ReturnType<typeof profileRow>>) {
  const subjects = db.prepare(`
    SELECT taxonomy_node_id as taxonomyNodeId,relation_type as relationType
    FROM learning_profile_subjects WHERE profile_id=? ORDER BY relation_type='primary' DESC, created_at
  `).all(row.id) as Array<{ taxonomyNodeId: string; relationType: string }>;
  const primary = row.primarySubjectId ? taxonomyNode(db, row.primarySubjectId) : null;
  const interests = subjects
    .filter(subject => subject.relationType === 'interest')
    .map(subject => taxonomyNode(db, subject.taxonomyNodeId))
    .filter(Boolean);
  return {
    id: row.id,
    userId: row.userId,
    profileName: row.profileName,
    isDefault: Boolean(row.isDefault),
    onboardingComplete: Boolean(row.onboardingComplete),
    pathway: taxonomyNode(db, row.pathwayNodeId),
    programme: taxonomyNode(db, row.programmeNodeId),
    stage: taxonomyNode(db, row.stageNodeId),
    specialisation: taxonomyNode(db, row.specialisationNodeId),
    primarySubject: primary,
    interests,
    interestNodeIds: interests.map(item => item?.id).filter(Boolean),
    languagePreferences: profileLanguages(parseJson<string[]>(row.languagePreferences, ['English'])),
    studyStyle: profileStudyStyle(row.studyStyle),
    sessionGoal: profileGoal(row.sessionGoal),
    academicYear: row.academicYear,
    academicTerm: row.academicTerm,
    metadata: parseJson<Record<string, unknown>>(row.metadata, {}),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function findDefaultProfile(db: Database.Database, userId: string) {
  const row = db.prepare('SELECT id FROM learning_profiles WHERE user_id=? ORDER BY is_default DESC, updated_at DESC LIMIT 1').get(userId) as { id: string } | undefined;
  return row ? profileRow(db, userId, row.id) : undefined;
}

function legacyProfile(db: Database.Database, userId: string) {
  return db.prepare('SELECT learning_path as learningPath,language,mode,onboarding_complete as onboardingComplete FROM profiles WHERE user_id=?').get(userId) as { learningPath?: string | null; language?: string; mode?: string; onboardingComplete?: number } | undefined;
}

function ensureLegacyProfile(db: Database.Database, userId: string): void {
  const existing = db.prepare('SELECT id FROM learning_profiles WHERE user_id=? LIMIT 1').get(userId);
  if (existing) return;
  const legacy = legacyProfile(db, userId);
  if (!legacy?.learningPath) return;
  const legacyAliases: Record<string, string> = {
    'computer science & ai': 'computer-science-engineering',
    'mbbs foundations': 'mbbs',
    'jee main + advanced': 'jee-main',
    'commerce & finance': 'commerce-accounting-taxation-finance',
    'banking & ssc': 'banking-recruitment',
    'research & phd': 'research-doctoral-lifelong-learning',
  };
  const legacyLookup = legacyAliases[legacy.learningPath.trim().toLowerCase()] || legacy.learningPath;
  const match = db.prepare("SELECT id,parent_id as parentId FROM taxonomy_nodes WHERE lower(display_name)=lower(?) OR lower(slug)=lower(?) LIMIT 1").get(legacyLookup, legacyLookup) as { id: string; parentId: string | null } | undefined;
  const createdAt = now();
  const profileId = id();
  db.prepare(`
    INSERT INTO learning_profiles(
      id,user_id,profile_name,pathway_node_id,programme_node_id,stage_node_id,
      specialisation_node_id,primary_subject_id,language_preferences,study_style,
      session_goal,metadata,is_default,onboarding_complete,created_at,updated_at
    ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
  `).run(
    profileId,
    userId,
    'Existing learning profile',
    match?.parentId ?? null,
    match?.id ?? null,
    null,
    null,
    null,
    JSON.stringify(profileLanguages([legacy.language || 'English'])),
    'quiet-co-study',
    'quiet co-study',
    JSON.stringify({ legacyLearningPath: legacy.learningPath, migrationRequired: true }),
    1,
    0,
    createdAt,
    createdAt,
  );
}

export type LearningContext = {
  profileId: string | null;
  subjectNodeId: string | null;
  language: string;
  studyStyle: string;
  sessionGoal: string;
  learningPath: string;
  context: Record<string, unknown>;
};

export function resolveLearningContext(db: Database.Database, userId: string, body: Body = {}): LearningContext {
  ensureLegacyProfile(db, userId);
  const requestedProfileId = text(body.profileId);
  const selected = requestedProfileId ? profileRow(db, userId, requestedProfileId) : findDefaultProfile(db, userId);
  const language = text(body.language) || (selected ? profileLanguages(parseJson<string[]>(selected.languagePreferences, ['English']))[0] : 'English');
  const subjectNodeId = validNode(db, body.sessionSubjectId ?? body.subjectNodeId ?? body.primarySubjectId) ?? selected?.primarySubjectId ?? null;
  const studyStyle = profileStudyStyle(body.studyStyle ?? selected?.studyStyle);
  const sessionGoal = profileGoal(body.sessionGoal ?? selected?.sessionGoal);
  const pathway = selected ? taxonomyNode(db, selected.pathwayNodeId)?.displayName : null;
  const programme = selected ? taxonomyNode(db, selected.programmeNodeId)?.displayName : null;
  const stage = selected ? taxonomyNode(db, selected.stageNodeId)?.displayName : null;
  const specialisation = selected ? taxonomyNode(db, selected.specialisationNodeId)?.displayName : null;
  const primarySubject = subjectNodeId ? taxonomyNode(db, subjectNodeId)?.displayName : null;
  const learningPath = text(body.learningPath) || [pathway, programme, stage, specialisation, primarySubject].filter(Boolean).join(' · ');
  const suppliedContext = body.sessionContext && typeof body.sessionContext === 'object' ? body.sessionContext as Record<string, unknown> : {};
  return {
    profileId: selected?.id ?? null,
    subjectNodeId,
    language,
    studyStyle,
    sessionGoal,
    learningPath,
    context: {
      pathwayNodeId: selected?.pathwayNodeId ?? null,
      programmeNodeId: selected?.programmeNodeId ?? null,
      stageNodeId: selected?.stageNodeId ?? null,
      specialisationNodeId: selected?.specialisationNodeId ?? null,
      ...suppliedContext,
    },
  };
}

export function recordLearningSessionContext(db: Database.Database, userId: string, context: LearningContext): string {
  const sessionId = id();
  db.prepare(`
    INSERT INTO learning_session_contexts(
      id,user_id,profile_id,subject_node_id,language,study_style,session_goal,context_json,created_at,expires_at
    ) VALUES (?,?,?,?,?,?,?,?,?,?)
  `).run(
    sessionId,
    userId,
    context.profileId,
    context.subjectNodeId,
    context.language,
    context.studyStyle,
    context.sessionGoal,
    JSON.stringify(context.context),
    now(),
    new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
  );
  db.prepare("DELETE FROM learning_session_contexts WHERE user_id=? AND expires_at <= ?").run(userId, now());
  return sessionId;
}

function profilePayload(db: Database.Database, body: Body, existing?: NonNullable<ReturnType<typeof profileRow>>) {
  const pathwayNodeId = validNode(db, body.pathwayNodeId) ?? existing?.pathwayNodeId ?? null;
  const programmeNodeId = validNode(db, body.programmeNodeId) ?? existing?.programmeNodeId ?? null;
  const stageNodeId = validNode(db, body.stageNodeId) ?? existing?.stageNodeId ?? null;
  const specialisationNodeId = validNode(db, body.specialisationNodeId) ?? existing?.specialisationNodeId ?? null;
  const primarySubjectId = validNode(db, body.primarySubjectId ?? body.subjectNodeId) ?? existing?.primarySubjectId ?? null;
  const interestNodeIds = arrayOfStrings(body.interestNodeIds ?? body.interests, 30)
    .map(value => validNode(db, value))
    .filter((value): value is string => Boolean(value));
  const profileName = text(body.profileName, existing?.profileName || 'My learning profile').slice(0, 100);
  const languageValue = body.languagePreferences ?? body.languages ?? (existing ? parseJson<string[]>(existing.languagePreferences, ['English']) : ['English']);
  const languages = profileLanguages(languageValue);
  const studyStyle = profileStudyStyle(body.studyStyle ?? existing?.studyStyle);
  const sessionGoal = profileGoal(body.sessionGoal ?? existing?.sessionGoal);
  const academicYear = text(body.academicYear ?? existing?.academicYear) || null;
  const academicTerm = text(body.academicTerm ?? existing?.academicTerm) || null;
  const metadata = body.metadata && typeof body.metadata === 'object'
    ? body.metadata as Record<string, unknown>
    : existing ? parseJson<Record<string, unknown>>(existing.metadata, {}) : {};
  return { pathwayNodeId, programmeNodeId, stageNodeId, specialisationNodeId, primarySubjectId, interestNodeIds, profileName, languages, studyStyle, sessionGoal, academicYear, academicTerm, metadata };
}

function profileValidation(payload: ReturnType<typeof profilePayload>) {
  if (!payload.pathwayNodeId) return 'Choose a learning path before saving.';
  if (!payload.primarySubjectId) return 'Choose one primary subject or focus before saving.';
  return null;
}

function saveLearningProfile(db: Database.Database, userId: string, body: Body, existing?: NonNullable<ReturnType<typeof profileRow>>) {
  const payload = profilePayload(db, body, existing);
  const error = profileValidation(payload);
  if (error) throw new Error(error);
  const profileId = existing?.id ?? id();
  const createdAt = existing?.createdAt ?? now();
  const updatedAt = now();
  const userProfileCount = (db.prepare('SELECT COUNT(*) as count FROM learning_profiles WHERE user_id=?').get(userId) as { count: number }).count;
  const requestedDefault = body.isDefault === true || body.isDefault === 1;
  const isDefault = existing ? (requestedDefault ? 1 : existing.isDefault) : (requestedDefault || userProfileCount === 0 ? 1 : 0);
  const transaction = db.transaction(() => {
    if (isDefault) db.prepare('UPDATE learning_profiles SET is_default=0 WHERE user_id=?').run(userId);
    db.prepare(`
      INSERT INTO learning_profiles(
        id,user_id,profile_name,pathway_node_id,programme_node_id,stage_node_id,
        specialisation_node_id,primary_subject_id,academic_year,academic_term,
        language_preferences,study_style,session_goal,metadata,is_default,
        onboarding_complete,created_at,updated_at
      ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(id) DO UPDATE SET
        profile_name=excluded.profile_name,pathway_node_id=excluded.pathway_node_id,
        programme_node_id=excluded.programme_node_id,stage_node_id=excluded.stage_node_id,
        specialisation_node_id=excluded.specialisation_node_id,primary_subject_id=excluded.primary_subject_id,
        academic_year=excluded.academic_year,academic_term=excluded.academic_term,
        language_preferences=excluded.language_preferences,study_style=excluded.study_style,
        session_goal=excluded.session_goal,metadata=excluded.metadata,
        is_default=excluded.is_default,onboarding_complete=1,updated_at=excluded.updated_at
    `).run(
      profileId,
      userId,
      payload.profileName,
      payload.pathwayNodeId,
      payload.programmeNodeId,
      payload.stageNodeId,
      payload.specialisationNodeId,
      payload.primarySubjectId,
      payload.academicYear,
      payload.academicTerm,
      JSON.stringify(payload.languages),
      payload.studyStyle,
      payload.sessionGoal,
      JSON.stringify(payload.metadata),
      isDefault,
      1,
      createdAt,
      updatedAt,
    );
    db.prepare('DELETE FROM learning_profile_subjects WHERE profile_id=?').run(profileId);
    const insertSubject = db.prepare('INSERT INTO learning_profile_subjects(profile_id,taxonomy_node_id,relation_type,created_at) VALUES (?,?,?,?)');
    insertSubject.run(profileId, payload.primarySubjectId, 'primary', updatedAt);
    for (const interest of payload.interestNodeIds) {
      if (interest !== payload.primarySubjectId) insertSubject.run(profileId, interest, 'interest', updatedAt);
    }
    const programmeName = taxonomyNode(db, payload.programmeNodeId)?.displayName;
    const pathwayName = taxonomyNode(db, payload.pathwayNodeId)?.displayName;
    const customProgrammeName = typeof payload.metadata.customProgrammeName === 'string' ? payload.metadata.customProgrammeName.trim() : '';
    const legacyPath = [pathwayName, customProgrammeName || programmeName].filter(Boolean).join(' · ') || payload.profileName;
    db.prepare(`
      INSERT INTO profiles(user_id,language,learning_path,mode,onboarding_complete,updated_at)
      VALUES (?,?,?,?,1,?)
      ON CONFLICT(user_id) DO UPDATE SET language=excluded.language,learning_path=excluded.learning_path,
        mode=excluded.mode,onboarding_complete=1,updated_at=excluded.updated_at
    `).run(userId, payload.languages[0], legacyPath, payload.sessionGoal, updatedAt);
  });
  transaction();
  return profileResponse(db, profileId ? (profileRow(db, userId, profileId) as NonNullable<ReturnType<typeof profileRow>>) : existing!);
}

export function registerLearning(app: FastifyInstance, db: Database.Database, currentUser: CurrentUser, ensureUser: EnsureUser): void {
  seedLearningTaxonomy(db);

  app.get('/api/v1/taxonomy', async request => {
    const query = request.query && typeof request.query === 'object' ? request.query as Body : {};
    return {
      nodes: taxonomyRows(db, {
        q: text(query.q),
        parentId: text(query.parentId),
        entityType: text(query.entityType),
        limit: Number(query.limit) || 200,
        includeArchived: query.includeArchived === 'true',
      }),
      languages: SUPPORTED_LEARNING_LANGUAGES,
      studyStyles: STUDY_STYLES,
      sessionGoals: SESSION_GOALS,
    };
  });

  app.get('/api/v1/taxonomy/:id', async (request, reply) => {
    const { id: nodeId } = request.params as { id: string };
    const node = taxonomyNode(db, nodeId);
    if (!node) return reply.code(404).send({ error: 'taxonomy entry not found' });
    const children = taxonomyRows(db, { parentId: node.id, limit: 200 });
    const curriculumVersions = db.prepare(`
      SELECT id,version_name as versionName,academic_level as academicLevel,metadata,
             source_authority as sourceAuthority,source_url as sourceUrl,
             verification_status as verificationStatus,last_reviewed_at as lastReviewedAt,status
      FROM curriculum_versions WHERE node_id=? ORDER BY version_name
    `).all(node.id).map(row => ({ ...row as Record<string, unknown>, metadata: parseJson<Record<string, unknown>>((row as { metadata?: unknown }).metadata, {}) }));
    return { node, children, curriculumVersions };
  });

  app.post('/api/v1/taxonomy/requests', async (request, reply) => {
    const userId = currentUser(request);
    ensureUser(userId);
    const body = bodyOf(request);
    const requestedName = text(body.requestedName || body.name).slice(0, 160);
    if (!requestedName) return reply.code(400).send({ error: 'requestedName is required' });
    const requestId = id();
    db.prepare(`
      INSERT INTO taxonomy_requests(id,user_id,requested_name,requested_type,parent_path,details,status,created_at)
      VALUES (?,?,?,?,?,?,?,?)
    `).run(requestId, userId, requestedName, text(body.requestedType || body.type) || null, text(body.parentPath) || null, text(body.details).slice(0, 1000) || null, 'open', now());
    return reply.code(201).send({ id: requestId, requestedName, status: 'open' });
  });

  app.get('/api/v1/learning-profiles', async request => {
    const userId = currentUser(request);
    ensureUser(userId);
    ensureLegacyProfile(db, userId);
    const rows = db.prepare('SELECT id FROM learning_profiles WHERE user_id=? ORDER BY is_default DESC, updated_at DESC').all(userId) as Array<{ id: string }>;
    const profiles = rows.map(row => profileResponse(db, profileRow(db, userId, row.id) as NonNullable<ReturnType<typeof profileRow>>));
    return {
      profiles,
      defaultProfileId: profiles.find(profile => profile.isDefault)?.id ?? null,
      onboardingComplete: profiles.some(profile => profile.onboardingComplete),
      languages: SUPPORTED_LEARNING_LANGUAGES,
      studyStyles: STUDY_STYLES,
      sessionGoals: SESSION_GOALS,
    };
  });

  app.get('/api/v1/learning-profiles/:id', async (request, reply) => {
    const userId = currentUser(request);
    const profileId = (request.params as { id: string }).id;
    const row = profileRow(db, userId, profileId);
    if (!row) return reply.code(404).send({ error: 'learning profile not found' });
    return profileResponse(db, row);
  });

  app.post('/api/v1/learning-profiles', async (request, reply) => {
    const userId = currentUser(request);
    ensureUser(userId);
    try {
      return reply.code(201).send(saveLearningProfile(db, userId, bodyOf(request)));
    } catch (error) {
      return reply.code(400).send({ error: error instanceof Error ? error.message : 'learning profile is invalid' });
    }
  });

  app.put('/api/v1/learning-profiles/:id', async (request, reply) => {
    const userId = currentUser(request);
    const profileId = (request.params as { id: string }).id;
    const existing = profileRow(db, userId, profileId);
    if (!existing) return reply.code(404).send({ error: 'learning profile not found' });
    try {
      return reply.send(saveLearningProfile(db, userId, bodyOf(request), existing));
    } catch (error) {
      return reply.code(400).send({ error: error instanceof Error ? error.message : 'learning profile is invalid' });
    }
  });

  app.post('/api/v1/learning-profiles/:id/default', async (request, reply) => {
    const userId = currentUser(request);
    const profileId = (request.params as { id: string }).id;
    const existing = profileRow(db, userId, profileId);
    if (!existing) return reply.code(404).send({ error: 'learning profile not found' });
    const transaction = db.transaction(() => {
      db.prepare('UPDATE learning_profiles SET is_default=0,updated_at=? WHERE user_id=?').run(now(), userId);
      db.prepare('UPDATE learning_profiles SET is_default=1,updated_at=? WHERE id=? AND user_id=?').run(now(), profileId, userId);
    });
    transaction();
    return { ok: true, defaultProfileId: profileId };
  });

  app.delete('/api/v1/learning-profiles/:id', async (request, reply) => {
    const userId = currentUser(request);
    const profileId = (request.params as { id: string }).id;
    const existing = profileRow(db, userId, profileId);
    if (!existing) return reply.code(404).send({ error: 'learning profile not found' });
    const count = (db.prepare('SELECT COUNT(*) as count FROM learning_profiles WHERE user_id=?').get(userId) as { count: number }).count;
    if (count <= 1) return reply.code(409).send({ error: 'keep at least one learning profile on the account' });
    const transaction = db.transaction(() => {
      db.prepare('DELETE FROM learning_profiles WHERE id=? AND user_id=?').run(profileId, userId);
      if (existing.isDefault) {
        const next = db.prepare('SELECT id FROM learning_profiles WHERE user_id=? ORDER BY updated_at DESC LIMIT 1').get(userId) as { id: string } | undefined;
        if (next) db.prepare('UPDATE learning_profiles SET is_default=1,updated_at=? WHERE id=?').run(now(), next.id);
      }
    });
    transaction();
    return { ok: true };
  });

  app.post('/api/v1/learning-session-contexts', async (request, reply) => {
    const userId = currentUser(request);
    ensureUser(userId);
    const context = resolveLearningContext(db, userId, bodyOf(request));
    const sessionId = recordLearningSessionContext(db, userId, context);
    return reply.code(201).send({ id: sessionId, ...context, subject: taxonomyNode(db, context.subjectNodeId) });
  });
}
