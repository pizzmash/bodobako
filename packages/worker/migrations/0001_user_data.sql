-- ユーザー単位で読み書きする小さな設定は同じ行に置き、画像とは分離する。
CREATE TABLE users (
  uid TEXT NOT NULL PRIMARY KEY,
  display_name TEXT NOT NULL,
  friend_code TEXT NOT NULL COLLATE NOCASE UNIQUE CHECK (length(friend_code) = 8),
  photo_url TEXT NOT NULL,
  card_style TEXT CHECK (card_style IS NULL OR json_type(card_style) = 'object'),
  favorite_games TEXT CHECK (favorite_games IS NULL OR json_type(favorite_games) = 'array'),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE avatars (
  uid TEXT NOT NULL PRIMARY KEY REFERENCES users(uid) ON DELETE CASCADE,
  content_type TEXT NOT NULL CHECK (content_type IN ('image/jpeg', 'image/png', 'image/webp')),
  data BLOB NOT NULL CHECK (typeof(data) = 'blob' AND length(data) BETWEEN 1 AND 65536)
);

-- 片方向を1行で表現。旧リストそれぞれの順番は1始まりで移し、新着はその前に並べる。
CREATE TABLE follows (
  id INTEGER PRIMARY KEY,
  owner_uid TEXT NOT NULL REFERENCES users(uid) ON DELETE CASCADE,
  friend_uid TEXT NOT NULL REFERENCES users(uid) ON DELETE CASCADE,
  following_order INTEGER NOT NULL DEFAULT 0,
  follower_order INTEGER NOT NULL DEFAULT 0,
  CHECK (owner_uid <> friend_uid),
  UNIQUE (owner_uid, friend_uid)
);
CREATE INDEX follows_by_friend ON follows(friend_uid);

CREATE TABLE invites (
  id INTEGER PRIMARY KEY,
  invite_id TEXT NOT NULL UNIQUE,
  invited_uid TEXT NOT NULL REFERENCES users(uid) ON DELETE CASCADE,
  inviter_uid TEXT NOT NULL REFERENCES users(uid) ON DELETE CASCADE,
  inviter_name TEXT NOT NULL,
  room_code TEXT NOT NULL,
  game_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('unread', 'read')),
  created_at INTEGER NOT NULL,
  read_at INTEGER,
  CHECK (invited_uid <> inviter_uid)
);
CREATE INDEX invites_by_recipient ON invites(invited_uid, created_at);
CREATE UNIQUE INDEX invites_unread ON invites(invited_uid, inviter_uid, room_code)
  WHERE status = 'unread';
