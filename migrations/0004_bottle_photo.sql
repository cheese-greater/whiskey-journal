-- The photo an admin chose for the bottle. entries.photo_key now holds a member's submission, waiting for review.
ALTER TABLE whiskeys ADD COLUMN photo_key TEXT;
