ALTER TABLE "characters" ADD COLUMN "starting_item" text;--> statement-breakpoint
ALTER TABLE "characters" ADD COLUMN "starting_item_roll_id" uuid;--> statement-breakpoint
ALTER TABLE "characters" ADD COLUMN "starting_item_inventory_id" uuid;--> statement-breakpoint
-- Jay's answer to starting-magic-item-list, passed on by Lars on 30 Nov 2026.
-- The rulings seed only adds keys a database doesn't have, so the row already
-- on file is answered here, and only while it still waits on Jay.
UPDATE "rulings" SET
  "sources" = 'Jay''s ruling starting-magic-items; WW silent (p. 57 names the DMG, pp. 121-125, among its treasure tables); Jay''s ruling, 30 Nov 2026 (passed on by Lars)',
  "answer" = 'Each new character picks one: a +1 weapon, +1 armor, a +1 shield, a random scroll (a roll on the DMG scrolls table), a treasure map, or one random roll on the DMG miscellaneous magic table. All PCs start at 5,000 XP, which is 3rd level for all but thieves, so they should have a magic item.',
  "status" = 'decided',
  "decided_at" = now()
WHERE "key" = 'starting-magic-item-list' AND "status" = 'pending';
