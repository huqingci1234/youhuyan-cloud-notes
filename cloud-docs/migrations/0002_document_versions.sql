-- Apply once to an existing youhuyan-cloud-docs D1 database.
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS document_versions (
  id TEXT PRIMARY KEY,
  document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS document_versions_lookup_idx
  ON document_versions(document_id, owner_id, created_at DESC);
