-- Supplies (src/lib/rules/supplies.ts, WW p. 17): pieces used from the opened pack,
-- and items off the price list that are used up in play.
ALTER TABLE "inventory" ADD COLUMN "used" smallint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "inventory" ADD COLUMN "consumable" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "inventory" ADD CONSTRAINT "inventory_used_range" CHECK ("inventory"."used" >= 0);--> statement-breakpoint
-- The class-kit lines off the price list that are used up: bolts, sling bullets, incense.
UPDATE "inventory" SET "consumable" = true
  WHERE "class_kit" IS NOT NULL AND "catalog_key" IS NULL AND "name" IN ('Bolts', 'Sling bullets', 'Incense');
