-- ユーザーの更新時も、送信者側の外部キー確認で招待を全件走査しない。
CREATE INDEX invites_by_sender ON invites(inviter_uid);
