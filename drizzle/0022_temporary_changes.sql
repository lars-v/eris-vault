CREATE TABLE "temporary_changes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"character_id" uuid NOT NULL,
	"ability" text NOT NULL,
	"amount" smallint NOT NULL,
	"reason" text NOT NULL,
	"added_by" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"ended_at" timestamp,
	"ended_by" text,
	CONSTRAINT "temporary_changes_ability_check" CHECK ("temporary_changes"."ability" in ('str', 'int', 'wis', 'dex', 'con', 'cha')),
	CONSTRAINT "temporary_changes_amount_check" CHECK ("temporary_changes"."amount" between -15 and 15 and "temporary_changes"."amount" <> 0)
);
--> statement-breakpoint
ALTER TABLE "temporary_changes" ADD CONSTRAINT "temporary_changes_character_id_characters_id_fk" FOREIGN KEY ("character_id") REFERENCES "public"."characters"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "temporary_changes" ADD CONSTRAINT "temporary_changes_added_by_user_id_fk" FOREIGN KEY ("added_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "temporary_changes" ADD CONSTRAINT "temporary_changes_ended_by_user_id_fk" FOREIGN KEY ("ended_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "temporary_changes_open" ON "temporary_changes" USING btree ("character_id") WHERE "temporary_changes"."ended_at" is null;