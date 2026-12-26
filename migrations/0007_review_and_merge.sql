-- 1 while a bottle a member added is waiting for an admin to look at it.
ALTER TABLE whiskeys ADD COLUMN needs_review INTEGER NOT NULL DEFAULT 0;

-- Catalog bottles merged into another one. The daily refresh skips them so they do not come back.
CREATE TABLE merged_catalog (external_id TEXT PRIMARY KEY);
