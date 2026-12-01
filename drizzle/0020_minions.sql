ALTER TABLE "characters" ADD COLUMN "master_id" uuid;--> statement-breakpoint
ALTER TABLE "characters" ADD COLUMN "loyalty" smallint;--> statement-breakpoint
ALTER TABLE "characters" ADD CONSTRAINT "characters_master_id_characters_id_fk" FOREIGN KEY ("master_id") REFERENCES "public"."characters"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "characters_master" ON "characters" USING btree ("master_id");--> statement-breakpoint
ALTER TABLE "characters" ADD CONSTRAINT "characters_not_own_master" CHECK ("characters"."master_id" <> "characters"."id");--> statement-breakpoint
ALTER TABLE "characters" ADD CONSTRAINT "characters_loyalty_with_master" CHECK (("characters"."master_id" is null) = ("characters"."loyalty" is null));