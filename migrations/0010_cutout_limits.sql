-- How many backgrounds each member removed on the latest day they did. The free plan's allowance is shared by everyone.
CREATE TABLE cutout_usage (
	user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
	day INTEGER NOT NULL,
	used INTEGER NOT NULL
);
