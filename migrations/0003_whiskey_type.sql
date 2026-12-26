-- Null means nobody has said yet. The allowed values live in shared/types.ts.
ALTER TABLE whiskeys ADD COLUMN type TEXT;
