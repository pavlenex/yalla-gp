-- Keep the v1 column and original entry IDs, including the tie-break order.
-- SQLite requires a table rebuild to widen the three-character CHECK.
CREATE TABLE scores_new (
  entry INTEGER PRIMARY KEY,
  initials TEXT NOT NULL CHECK(length(initials) BETWEEN 1 AND 20),
  team INTEGER NOT NULL CHECK(team BETWEEN 0 AND 4),
  elapsed INTEGER NOT NULL CHECK(elapsed BETWEEN 75000 AND 1800000),
  posted INTEGER NOT NULL
) STRICT;
INSERT INTO scores_new(entry, initials, team, elapsed, posted)
  SELECT entry, initials, team, elapsed, posted FROM scores;
DROP TABLE scores;
ALTER TABLE scores_new RENAME TO scores;
CREATE INDEX fastest ON scores(elapsed, posted, entry);
CREATE TRIGGER trim_board AFTER INSERT ON scores
BEGIN
  DELETE FROM scores WHERE entry IN (
    SELECT entry FROM scores ORDER BY elapsed, posted, entry LIMIT -1 OFFSET 100
  );
END;
