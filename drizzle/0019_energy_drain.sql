ALTER TABLE "characters" ADD COLUMN "str_drained" smallint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "characters" ADD COLUMN "con_drained" smallint DEFAULT 0 NOT NULL;--> statement-breakpoint
-- House rules of 28 Nov 2026. The rulings seed in scripts/migrate.mjs only adds
-- keys a database doesn't have, so rows already on file are brought up to date
-- here. A question is changed only while it still waits on Jay; his answers are
-- never touched.
-- WW p. 56 is now in the vault's copy and answers energy-drain.
UPDATE "rulings" SET
  "question" = 'Energy drain (Jay''s ruling drain-hp-current): undead drain abilities, temporarily. Which undead drain which ability, how much, and how do the points come back?',
  "sources" = 'WW p. 56 (house rules of 28 Nov 2026); Jay''s rulings drain-xp, drain-hp-current, regain-drained-level',
  "answer" = 'Answered by WW p. 56: wights, wraiths and other lesser undead drain 1d6 Constitution; spectres, vampires and other greater undead drain 2d4 Constitution; shadows drain 1d6 Strength. Scores recover at a rate of 1 per day. A character drained to 0 in a score is lost, and becomes an undead of the given type. The sheet tracks drained Strength and Constitution.',
  "status" = 'decided'
WHERE "key" = 'energy-drain' AND "status" = 'pending';--> statement-breakpoint
-- WW pp. 26-27 now give magic-user and cleric spells and hit dice past 10th.
UPDATE "rulings" SET
  "question" = 'What changes past 10th level? WW pp. 26-27 now give magic-user spells and hit dice to 22nd level, and cleric spells and hit dice to 20th. WW pp. 7-9 still give saving throws only to 10th, and nothing past 10th for fighting-men and thieves. Until then, the vault stops at 10th level; XP keeps counting.',
  "sources" = 'WW pp. 7-9, 26-27; Jay''s ruling name-level-xp'
WHERE "key" = 'past-tenth-level' AND "status" = 'pending';--> statement-breakpoint
-- Asked of the earlier edition's spell notes, never deployed: WW pp. 30-54 now
-- describe every spell, Create Food and Drink included.
DELETE FROM "rulings" WHERE "key" IN ('spell-text-missing', 'create-food-and-drink') AND "status" = 'pending' AND "decided_by" IS NULL;--> statement-breakpoint
-- The treasure notes moved from p. 33 to p. 57.
UPDATE "rulings" SET "sources" = replace("sources", '(p. 33 covers random treasure', '(p. 57 covers random treasure')
WHERE "key" = 'starting-magic-items';--> statement-breakpoint
-- Liz's imported sheet stars Snake Charm and Prayer. The flag said they weren't
-- on the WW cleric list; WW p. 29 now lists them as Greyhawk spells. The flag
-- stays, reworded, for Jay (pending ruling greyhawk-spells).
UPDATE "characters" SET "import_flags" = (
  SELECT jsonb_agg(
    CASE WHEN f->>'title' = 'Spells not on the house list' AND f->>'source' = 'WW p. 26'
      THEN jsonb_build_object(
        'title', 'Greyhawk spells',
        'body', 'Snake Charm and Prayer are marked * on the sheet. WW p. 29 lists them as Greyhawk spells, "optionally available" (pending ruling greyhawk-spells).',
        'source', 'WW p. 29')
      ELSE f END
    ORDER BY i)
  FROM jsonb_array_elements("import_flags") WITH ORDINALITY AS t(f, i)
)
WHERE "import_flags" @> '[{"title": "Spells not on the house list", "source": "WW p. 26"}]'::jsonb;
--> statement-breakpoint
-- Missile ranges are on p. 21 of the house rules, not p. 19 (the 16 Nov copy's numbering).
UPDATE "rulings" SET
  "question" = replace("question", 'WW p. 19 prints ', 'WW p. 21 prints '),
  "sources" = replace("sources", 'WW p. 19', 'WW p. 21')
WHERE "key" IN ('dart-long-range', 'sling-long-range');
