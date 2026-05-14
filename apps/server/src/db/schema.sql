-- Users
CREATE TABLE IF NOT EXISTS users (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email        TEXT NOT NULL UNIQUE,
  name         TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  color        TEXT NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Sessions (server-side, cookie holds the id)
CREATE TABLE IF NOT EXISTS sessions (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions(user_id);

-- Documents
CREATE TABLE IF NOT EXISTS documents (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title      TEXT NOT NULL DEFAULT 'Untitled',
  owner_id   UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS documents_owner_idx ON documents(owner_id);

-- Sharing/ACL. Simple model: a row means user has access.
-- role: 'viewer' | 'editor'. Owner is implicit (documents.owner_id).
CREATE TABLE IF NOT EXISTS document_members (
  document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role        TEXT NOT NULL CHECK (role IN ('viewer','editor')),
  PRIMARY KEY (document_id, user_id)
);

-- Periodic snapshots of the materialized document state.
-- Saves replay cost when a new client joins.
CREATE TABLE IF NOT EXISTS document_snapshots (
  document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  version     BIGINT NOT NULL,
  data        JSONB NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (document_id, version)
);

-- Append-only op log. We replay from latest snapshot + ops on join.
-- In a v2 you'd garbage collect ops older than the latest snapshot.
CREATE TABLE IF NOT EXISTS document_ops (
  document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  seq         BIGSERIAL,
  actor_id    UUID NOT NULL,
  hlc         TEXT NOT NULL,
  op          JSONB NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (document_id, seq)
);
CREATE INDEX IF NOT EXISTS document_ops_hlc_idx ON document_ops(document_id, hlc);

CREATE TABLE IF NOT EXISTS document_share_tokens (
  token       TEXT PRIMARY KEY,
  document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  role        TEXT NOT NULL CHECK (role IN ('viewer','editor')) DEFAULT 'editor',
  created_by  UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at  TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS share_tokens_doc_idx ON document_share_tokens(document_id);

-- Edit-access requests from anonymous viewers (after they sign in).
CREATE TABLE IF NOT EXISTS edit_requests (
  document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (document_id, user_id)
);
