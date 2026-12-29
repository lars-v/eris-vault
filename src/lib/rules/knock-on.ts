import type { CharacterClass } from "@/db/schema";
import { ABILITY_NAMES, abilityModifier, canReadAndWrite, formatModifier, surviveAdversity, type Ability } from "./abilities";
import { CLASS_NAMES } from "./advancement";
import type { HpMaxChange } from "./overrides";
import { staffCapacity } from "./staff";

/**
 * What a new score changes on the sheet, in words, for the score editor to
 * show before the change is saved. Each line names where the sheet takes it
 * from: the bonus table (WW p. 5) and the rules modules that read it. While a
 * score is changed for a time every bonus follows the changed score (table
 * decision temporary-scores); a change for good also recounts maximum hit
 * points for a new Constitution modifier (Jay's ruling con-change-hp).
 *
 * `from` and `to` are the scores bonuses come from, before and after: the
 * full score with its changes for a time, kept within 3 to 18.
 */
export type KnockOnInput = {
  ability: Ability;
  from: number;
  to: number;
  classes: readonly CharacterClass[];
  /** "time": a change for a time. "good": a change for good, with its maximum hit point recount. */
  lasting: "time" | "good";
  /**
   * Maximum hit points per class after a change for good, from
   * planScoreChange. Null when they can't be recounted; left out when not
   * worked out yet (the editor, before saving).
   */
  hpMax?: HpMaxChange[] | null;
};

export function knockOn({ ability, from, to, classes, lasting, hpMax }: KnockOnInput): string[] {
  const name = ABILITY_NAMES[ability];
  const before = abilityModifier(from);
  const after = abilityModifier(to);
  const lines: string[] = [];
  const moved = before !== after;
  lines.push(
    moved
      ? `${name} bonus ${formatModifier(before)} → ${formatModifier(after)} (WW p. 5).`
      : `${name} bonus stays ${formatModifier(before)} (WW p. 5).`,
  );

  if (ability === "str" && moved) lines.push("Melee to hit and damage on the weapon table follow it (WW p. 5).");
  if (ability === "dex" && moved) lines.push("Armor class and thrown and missile to hit follow it (WW p. 5).");
  if (ability === "con") {
    if (lasting === "good" && moved) {
      if (hpMax === null) lines.push("Maximum hit points can't be recounted from the rolls, so only Jay can make this change.");
      else if (hpMax === undefined) lines.push("Maximum hit points are recounted for every level with the new bonus (Jay's ruling con-change-hp).");
      else if (hpMax.length > 0) {
        for (const h of hpMax) {
          const which = classes.length > 1 ? ` (${CLASS_NAMES[h.cls]})` : "";
          lines.push(`Maximum hit points${which} ${h.from} → ${h.to}, recounted for every level (Jay's ruling con-change-hp).`);
        }
      }
    }
    if (lasting === "time" && moved) {
      lines.push("A hit die rolled while it lasts uses the new bonus. Maximum hit points already rolled stay as they are (table decision temporary-scores).");
    }
    const [a, b] = [surviveAdversity(from), surviveAdversity(to)];
    if (a !== b) lines.push(`Survive adversity ${a}% → ${b}% (table ruling, 25 Nov 2026).`);
  }
  if (ability === "int") {
    const [a, b] = [canReadAndWrite(from), canReadAndWrite(to)];
    if (a !== b) lines.push(b ? "Can read and write again (WW p. 11)." : "Can't read or write (WW p. 11; Jay's ruling low-int-literacy).");
    const [s, t] = [staffCapacity(classes, from), staffCapacity(classes, to)];
    if (s !== t) lines.push(`The spell staff or wand holds ${t} 1st-level spell${t === 1 ? "" : "s"}, not ${s} (WW pp. 5, 7).`);
  }
  if (ability === "wis" && classes.includes("cleric") && Math.max(0, before) !== Math.max(0, after)) {
    lines.push("A cleric's 1st-level spells a day follow the Wisdom bonus (WW p. 5).");
  }
  if (ability === "cha" && moved) lines.push(`A new minion's loyalty would start at ${formatModifier(after)} (WW p. 15).`);
  return lines;
}
