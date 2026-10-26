-- Universal learning taxonomy, versioned context, and account-owned profiles.
-- This migration is additive: the legacy profiles table and learning_path field
-- remain available for older clients and are not rewritten.

CREATE TABLE IF NOT EXISTS taxonomy_nodes (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  canonical_name TEXT NOT NULL,
  display_name TEXT NOT NULL,
  aliases TEXT NOT NULL DEFAULT '[]',
  entity_type TEXT NOT NULL,
  parent_id TEXT REFERENCES taxonomy_nodes(id) ON DELETE SET NULL,
  metadata TEXT NOT NULL DEFAULT '{}',
  source_authority TEXT,
  source_url TEXT,
  verification_status TEXT NOT NULL DEFAULT 'unverified-starter',
  last_reviewed_at TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','archived','deprecated'))
);

CREATE INDEX IF NOT EXISTS idx_taxonomy_nodes_parent ON taxonomy_nodes(parent_id, status, display_name);
CREATE INDEX IF NOT EXISTS idx_taxonomy_nodes_type ON taxonomy_nodes(entity_type, status, display_name);

CREATE TABLE IF NOT EXISTS taxonomy_relationships (
  from_node_id TEXT NOT NULL REFERENCES taxonomy_nodes(id) ON DELETE CASCADE,
  to_node_id TEXT NOT NULL REFERENCES taxonomy_nodes(id) ON DELETE CASCADE,
  relationship_type TEXT NOT NULL,
  metadata TEXT NOT NULL DEFAULT '{}',
  PRIMARY KEY(from_node_id, to_node_id, relationship_type)
);

CREATE INDEX IF NOT EXISTS idx_taxonomy_relationships_target ON taxonomy_relationships(to_node_id, relationship_type);

CREATE TABLE IF NOT EXISTS curriculum_versions (
  id TEXT PRIMARY KEY,
  node_id TEXT NOT NULL REFERENCES taxonomy_nodes(id) ON DELETE CASCADE,
  version_name TEXT NOT NULL,
  academic_level TEXT,
  metadata TEXT NOT NULL DEFAULT '{}',
  source_authority TEXT,
  source_url TEXT,
  verification_status TEXT NOT NULL DEFAULT 'unverified-starter',
  last_reviewed_at TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','archived','deprecated')),
  UNIQUE(node_id, version_name)
);

CREATE TABLE IF NOT EXISTS learning_profiles (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  profile_name TEXT NOT NULL,
  pathway_node_id TEXT REFERENCES taxonomy_nodes(id) ON DELETE SET NULL,
  programme_node_id TEXT REFERENCES taxonomy_nodes(id) ON DELETE SET NULL,
  stage_node_id TEXT REFERENCES taxonomy_nodes(id) ON DELETE SET NULL,
  specialisation_node_id TEXT REFERENCES taxonomy_nodes(id) ON DELETE SET NULL,
  primary_subject_id TEXT REFERENCES taxonomy_nodes(id) ON DELETE SET NULL,
  academic_year TEXT,
  academic_term TEXT,
  language_preferences TEXT NOT NULL DEFAULT '["English"]',
  study_style TEXT NOT NULL DEFAULT 'quiet-co-study',
  session_goal TEXT NOT NULL DEFAULT 'quiet co-study',
  metadata TEXT NOT NULL DEFAULT '{}',
  is_default INTEGER NOT NULL DEFAULT 0 CHECK(is_default IN (0,1)),
  onboarding_complete INTEGER NOT NULL DEFAULT 0 CHECK(onboarding_complete IN (0,1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_learning_profiles_user ON learning_profiles(user_id, is_default DESC, updated_at DESC);

CREATE TABLE IF NOT EXISTS learning_profile_subjects (
  profile_id TEXT NOT NULL REFERENCES learning_profiles(id) ON DELETE CASCADE,
  taxonomy_node_id TEXT NOT NULL REFERENCES taxonomy_nodes(id) ON DELETE CASCADE,
  relation_type TEXT NOT NULL CHECK(relation_type IN ('primary','interest')),
  created_at TEXT NOT NULL,
  PRIMARY KEY(profile_id, taxonomy_node_id, relation_type)
);

CREATE INDEX IF NOT EXISTS idx_learning_profile_subjects_profile ON learning_profile_subjects(profile_id, relation_type);

CREATE TABLE IF NOT EXISTS learning_session_contexts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  profile_id TEXT REFERENCES learning_profiles(id) ON DELETE SET NULL,
  subject_node_id TEXT REFERENCES taxonomy_nodes(id) ON DELETE SET NULL,
  language TEXT NOT NULL,
  study_style TEXT,
  session_goal TEXT,
  context_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_learning_sessions_user ON learning_session_contexts(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS taxonomy_requests (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  requested_name TEXT NOT NULL,
  requested_type TEXT,
  parent_path TEXT,
  details TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','accepted','declined','duplicate')),
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_taxonomy_requests_user ON taxonomy_requests(user_id, created_at DESC);

ALTER TABLE pods ADD COLUMN learning_profile_id TEXT;
ALTER TABLE pods ADD COLUMN primary_subject_id TEXT;
ALTER TABLE pods ADD COLUMN study_style TEXT;
ALTER TABLE pods ADD COLUMN session_goal TEXT;
ALTER TABLE pods ADD COLUMN context_json TEXT NOT NULL DEFAULT '{}';

CREATE INDEX IF NOT EXISTS idx_pods_learning_context
  ON pods(primary_subject_id, language, session_goal, study_style, created_at);
