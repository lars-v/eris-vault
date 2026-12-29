CREATE TABLE "sheet_changes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"character_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"kind" text NOT NULL,
	"detail" jsonb NOT NULL,
	"undoes" uuid,
	"created_at" timestamp DEFAULT clock_timestamp() NOT NULL,
	CONSTRAINT "sheet_changes_kind_check" CHECK ("sheet_changes"."kind" in ('hp', 'coins', 'xp', 'drain', 'temp_added', 'temp_ended', 'score', 'supply'))
);
--> statement-breakpoint
ALTER TABLE "sheet_changes" ADD CONSTRAINT "sheet_changes_character_id_characters_id_fk" FOREIGN KEY ("character_id") REFERENCES "public"."characters"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sheet_changes" ADD CONSTRAINT "sheet_changes_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sheet_changes" ADD CONSTRAINT "sheet_changes_undoes_sheet_changes_id_fk" FOREIGN KEY ("undoes") REFERENCES "public"."sheet_changes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "sheet_changes_character" ON "sheet_changes" USING btree ("character_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "sheet_changes_undone_once" ON "sheet_changes" USING btree ("undoes");--> statement-breakpoint
-- The change history can be added to, never changed or removed (an undo is a new row).
CREATE TRIGGER sheet_changes_insert_only BEFORE UPDATE OR DELETE ON "sheet_changes"
  FOR EACH ROW EXECUTE FUNCTION eris_insert_only();
