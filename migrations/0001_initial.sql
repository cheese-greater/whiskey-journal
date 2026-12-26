CREATE TABLE users (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	username TEXT NOT NULL UNIQUE,
	display_name TEXT NOT NULL,
	password_hash TEXT NOT NULL,
	is_admin INTEGER NOT NULL DEFAULT 0,
	created_at INTEGER NOT NULL
);

CREATE TABLE sessions (
	token_hash TEXT PRIMARY KEY,
	user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
	expires_at INTEGER NOT NULL
);
CREATE INDEX sessions_user ON sessions(user_id);

-- user_id is null for a new-member invite, and set for a password reset link.
CREATE TABLE invites (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	token_hash TEXT NOT NULL UNIQUE,
	label TEXT NOT NULL,
	user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
	expires_at INTEGER NOT NULL
);

CREATE TABLE login_failures (
	bucket TEXT PRIMARY KEY,
	failures INTEGER NOT NULL,
	resets_at INTEGER NOT NULL
);

-- external_id is set for catalog rows (DramLog) and null for bottles added by members.
CREATE TABLE whiskeys (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	external_id TEXT UNIQUE,
	name TEXT NOT NULL,
	distillery TEXT NOT NULL,
	region TEXT,
	country TEXT,
	age INTEGER,
	abv REAL,
	external_image_url TEXT,
	search_text TEXT NOT NULL,
	created_by INTEGER REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE entries (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
	whiskey_id INTEGER NOT NULL REFERENCES whiskeys(id),
	position INTEGER NOT NULL,
	note TEXT NOT NULL DEFAULT '',
	photo_key TEXT,
	created_at INTEGER NOT NULL,
	UNIQUE (user_id, whiskey_id)
);
CREATE INDEX entries_whiskey ON entries(whiskey_id);
CREATE INDEX entries_photo ON entries(photo_key);
