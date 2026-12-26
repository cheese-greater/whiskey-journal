-- Whatever the label uses to tell releases apart: a batch code, barrel number, or year.
ALTER TABLE whiskeys ADD COLUMN batch TEXT;
