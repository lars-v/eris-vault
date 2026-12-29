-- Spellbooks and prayer scrolls bought for a level of spells (WW p. 25; Jay's ruling
-- spell-book-costs, 28 Dec 2026; src/lib/rules/spell-books.ts): the spell level a gear row holds.
ALTER TABLE "inventory" ADD COLUMN "spell_book_level" smallint;--> statement-breakpoint
ALTER TABLE "inventory" ADD CONSTRAINT "inventory_spell_book_level_range" CHECK ("inventory"."spell_book_level" between 1 and 9);