CREATE TABLE companies (
  team INTEGER PRIMARY KEY CHECK(team BETWEEN 0 AND 4),
  votes INTEGER NOT NULL DEFAULT 0 CHECK(votes>=0)
) STRICT;
INSERT INTO companies(team) VALUES(0),(1),(2),(3),(4);
CREATE TABLE favorites (
  voter TEXT PRIMARY KEY,
  team INTEGER NOT NULL REFERENCES companies(team)
) STRICT;
CREATE TRIGGER add_vote AFTER INSERT ON favorites
BEGIN
 UPDATE companies SET votes=votes+1 WHERE team=NEW.team;
END;
CREATE TRIGGER move_vote AFTER UPDATE OF team ON favorites WHEN NEW.team<>OLD.team
BEGIN
 UPDATE companies SET votes=votes-1 WHERE team=OLD.team;
 UPDATE companies SET votes=votes+1 WHERE team=NEW.team;
END;
CREATE TRIGGER remove_vote AFTER DELETE ON favorites
BEGIN
 UPDATE companies SET votes=votes-1 WHERE team=OLD.team;
END;
