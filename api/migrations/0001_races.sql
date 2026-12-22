CREATE TABLE runs (
  ticket TEXT PRIMARY KEY,
  team INTEGER NOT NULL CHECK(team BETWEEN 0 AND 4),
  started INTEGER NOT NULL,
  updated INTEGER NOT NULL,
  laps INTEGER NOT NULL DEFAULT 0 CHECK(laps BETWEEN 0 AND 3),
  elapsed INTEGER NOT NULL DEFAULT 0 CHECK(elapsed BETWEEN 0 AND 1800000),
  CHECK (updated >= started)
) STRICT;
CREATE INDEX runs_expire ON runs(started);

CREATE TABLE scores (
  entry INTEGER PRIMARY KEY,
  initials TEXT NOT NULL CHECK(initials GLOB '[A-Z0-9][A-Z0-9][A-Z0-9]'),
  team INTEGER NOT NULL CHECK(team BETWEEN 0 AND 4),
  elapsed INTEGER NOT NULL CHECK(elapsed BETWEEN 75000 AND 1800000),
  posted INTEGER NOT NULL
) STRICT;
CREATE INDEX fastest ON scores(elapsed, posted, entry);

-- Keep a fixed-size board. Ticket invalidation and publication share a transaction.
CREATE TRIGGER trim_board AFTER INSERT ON scores
BEGIN
  DELETE FROM scores WHERE entry IN (
    SELECT entry FROM scores ORDER BY elapsed, posted, entry LIMIT -1 OFFSET 100
  );
END;
