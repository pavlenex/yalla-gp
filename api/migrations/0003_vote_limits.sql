-- Short-lived counters only. No raw address or link to a voter, team or race.
CREATE TABLE vote_windows (
  hour INTEGER PRIMARY KEY,
  salt TEXT NOT NULL
) STRICT;
CREATE TABLE vote_limits (
  hour INTEGER NOT NULL,
  bucket TEXT NOT NULL,
  used INTEGER NOT NULL CHECK(used BETWEEN 1 AND 12),
  PRIMARY KEY (hour, bucket)
) STRICT;
