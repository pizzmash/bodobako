-- 移行 CLI 専用。空の DB への初回投入と同じスナップショットの再開だけを許可する。
CREATE TABLE user_import (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  fingerprint TEXT NOT NULL,
  completed INTEGER NOT NULL DEFAULT 0 CHECK (completed IN (0, 1))
);
