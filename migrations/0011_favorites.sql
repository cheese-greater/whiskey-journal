-- The members someone has starred, kept with their account.
CREATE TABLE favorites (
	user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
	member_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
	PRIMARY KEY (user_id, member_id)
) WITHOUT ROWID;
CREATE INDEX favorites_member ON favorites(member_id);
