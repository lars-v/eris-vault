-- Table decision on temporary-scores, by Lars on 30 Nov 2026 (src/lib/rules/temporary.ts).
-- The rulings seed only adds keys a database doesn't have, so the row already
-- on file is answered here, and only while it still waits.
UPDATE "rulings" SET
  "sources" = 'WW pp. 5, 45, 56, 64 silent; Jay''s ruling ability-range; table decision (Lars), 30 Nov 2026',
  "answer" = 'Yes. While a score is changed, every bonus and penalty follows the changed score, and a hit die rolled then uses it. Drain counts from the full score.',
  "status" = 'decided',
  "decided_at" = now()
WHERE "key" = 'temporary-scores' AND "status" = 'pending';
