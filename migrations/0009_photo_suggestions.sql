-- One waiting photo per member per bottle, whether or not the bottle is on their list. Sending another replaces it.
CREATE TABLE photos (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	whiskey_id INTEGER NOT NULL REFERENCES whiskeys(id) ON DELETE CASCADE,
	user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
	photo_key TEXT NOT NULL UNIQUE,
	UNIQUE (whiskey_id, user_id)
);
INSERT INTO photos (whiskey_id, user_id, photo_key)
SELECT whiskey_id, user_id, photo_key FROM entries WHERE photo_key IS NOT NULL ORDER BY id;
DROP INDEX entries_photo;
ALTER TABLE entries DROP COLUMN photo_key;
