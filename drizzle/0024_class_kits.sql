-- The class kit that added a gear row (src/lib/rules/class-kits.ts, Jay's class kits
-- of 10 Dec 2026), so taking a kit again replaces its lines that aren't on the price list.
ALTER TABLE "inventory" ADD COLUMN "class_kit" text;
