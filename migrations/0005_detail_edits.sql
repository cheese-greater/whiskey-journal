-- Set once an approved edit changes a catalog bottle, so the daily refresh stops overwriting its details.
ALTER TABLE whiskeys ADD COLUMN is_edited INTEGER NOT NULL DEFAULT 0;

-- One waiting edit per member per bottle. changes is JSON holding only the fields that differ. Sending another edit
-- replaces the row under a new id, so an admin can never approve a version they have not seen.
CREATE TABLE edits (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	whiskey_id INTEGER NOT NULL REFERENCES whiskeys(id) ON DELETE CASCADE,
	user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
	changes TEXT NOT NULL,
	UNIQUE (whiskey_id, user_id)
);
