-- Countries now come from a fixed list, so older spellings move to the names on it.
UPDATE whiskeys SET country = 'United States', search_text = search_text || ' united states'
WHERE lower(trim(country)) IN ('usa', 'us', 'u.s.', 'u.s.a.', 'america', 'united states', 'united states of america')
	AND country <> 'United States';
UPDATE whiskeys SET country = 'Scotland' WHERE country = 'Scotland/Iceland';
