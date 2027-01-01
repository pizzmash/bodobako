-- R2 で同じ UID に複数の検索コードが発行された場合も、表示は users の1件に固定する。
CREATE TABLE friend_code_aliases (
  code TEXT NOT NULL PRIMARY KEY COLLATE NOCASE CHECK (length(code) = 8),
  uid TEXT NOT NULL REFERENCES users(uid) ON DELETE CASCADE
);
CREATE INDEX aliases_by_user ON friend_code_aliases(uid);

-- 一意性は2テーブルをまたぐ。UPSERT で既存のプロフィールを更新する場合は
-- 新しいコードを使わないので、実際に挿入されたコードだけを検査する。
CREATE TRIGGER users_check_code_insert AFTER INSERT ON users
WHEN EXISTS (SELECT 1 FROM friend_code_aliases WHERE code = NEW.friend_code)
BEGIN
  SELECT RAISE(ABORT, 'reserved friend code');
END;
CREATE TRIGGER users_check_code_update BEFORE UPDATE OF friend_code ON users
WHEN EXISTS (SELECT 1 FROM friend_code_aliases WHERE code = NEW.friend_code)
BEGIN
  SELECT RAISE(ABORT, 'reserved friend code');
END;
CREATE TRIGGER aliases_check_code_insert BEFORE INSERT ON friend_code_aliases
WHEN EXISTS (SELECT 1 FROM users WHERE friend_code = NEW.code)
BEGIN
  SELECT RAISE(ABORT, 'reserved friend code');
END;
CREATE TRIGGER aliases_check_code_update BEFORE UPDATE OF code ON friend_code_aliases
WHEN EXISTS (SELECT 1 FROM users WHERE friend_code = NEW.code)
BEGIN
  SELECT RAISE(ABORT, 'reserved friend code');
END;
