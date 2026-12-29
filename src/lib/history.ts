import "server-only";
import { db } from "@/db";
import { sheetChanges } from "@/db/schema";
import { detailColumn, type ChangeDetail } from "@/lib/rules/history";

/**
 * Records one change on the sheet's history (src/lib/rules/history.ts), in the
 * transaction that makes the change, so the two stand or fall together.
 * `undoes` names the change an undo takes back.
 */
export async function recordChange(
  tx: Pick<typeof db, "insert">,
  userId: string,
  characterId: string,
  detail: ChangeDetail,
  undoes: string | null = null,
) {
  await tx.insert(sheetChanges).values({ characterId, userId, kind: detail.kind, detail: detailColumn(detail), undoes });
}
