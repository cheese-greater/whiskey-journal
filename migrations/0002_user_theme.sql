-- Null means the member has not chosen a theme, so each device follows its own setting.
ALTER TABLE users ADD COLUMN theme TEXT CHECK (theme IN ('light', 'dark'));
