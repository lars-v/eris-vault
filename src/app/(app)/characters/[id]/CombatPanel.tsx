import { Fragment } from "react";
import { Panel } from "@/components/ui";
import type { Alignment, CharacterClass, Race } from "@/db/schema";
import { abilityModifier, formatModifier } from "@/lib/rules/abilities";
import { cappedLevelFor, CLASS_NAMES } from "@/lib/rules/advancement";
import { ARMOR_CLASSES, combatRows } from "@/lib/rules/combat";
import { ordinal } from "@/lib/rules/levelup";
import { thiefSkills } from "@/lib/rules/thief";
import { canAffectUndead, patronTurnBonus, turningGroups } from "@/lib/rules/turning";
import { countLabel, piecesLeft } from "@/lib/rules/supplies";
import { WEAPONS_SOURCE, type WeaponRow, type WeaponTable, type WeaponView } from "@/lib/rules/weapons";
import { UseButton, type SupplyTarget } from "./SupplyUse";
import { WeaponName } from "./WeaponWindow";

type ClassRow = { id: string; class: CharacterClass; xp: number };

const cell = "px-1.5 py-1 text-center font-mono";

const USE_LABEL = { melee: "Melee", hurled: "Thrown", missile: "Missile" } as const;

/**
 * The cards of the sheet's Play tab, one after another: the weapon table from
 * page 1 of the paper sheet (damage and ranges WW p. 21), then the rolls that
 * change with level, each in a card of its own: to hit (WW pp. 19-20), thief
 * skills (WW p. 9) and a cleric's power over undead (WW p. 8). Elves keep a
 * record per class (WW p. 10), so every class gets its own cards.
 */
export function CombatPanel({
  race,
  alignment,
  deity,
  str,
  dex,
  classes,
  weapons,
  ammo,
  characterId,
  canUse,
}: {
  race: Race | null;
  alignment: Alignment | null;
  /** The patron, for Ashan's +1 to turning rolls (Jay's ruling). */
  deity: string | null;
  str: number | null;
  dex: number | null;
  classes: ClassRow[];
  weapons: WeaponTable;
  /** By weapon item: what it shoots or throws with what's left (WW pp. 17, 21), for the row's Shoot or Throw button. */
  ammo: Record<string, SupplyTarget[]>;
  characterId: string;
  /** The player, Jay or an admin (can.editGear) may use ammunition up. */
  canUse: boolean;
}) {
  const strMod = str === null ? null : abilityModifier(str);
  const dexMod = dex === null ? null : abilityModifier(dex);
  return (
    <>
      <WeaponsSection weapons={weapons} ammo={ammo} characterId={characterId} canUse={canUse} />
      {classes.map((k) => {
        const level = cappedLevelFor(race, k.class, k.xp).level;
        const rows = combatRows(k.class, level);
        const undeadOk = canAffectUndead(alignment);
        // An elf has a card of each kind per class, so each names its class.
        const whose = classes.length > 1 ? ` · ${CLASS_NAMES[k.class]}, ${ordinal(level)} level` : "";
        return (
          <Fragment key={k.id}>
            <Panel title={`Roll to hit on d20${whose}`} aside="Woundwort's Warren p. 20">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-xs text-subtle">
                      <th className="px-1.5 py-1 text-left font-normal">AC</th>
                      {ARMOR_CLASSES.map((ac) => (
                        <th key={ac} className={`${cell} font-normal`}>
                          {ac}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.row} className="border-t border-rule">
                        <th className="px-1.5 py-1.5 text-left text-xs font-normal whitespace-nowrap text-subtle">
                          Need
                        </th>
                        {r.toHit.map((n, i) => (
                          <td key={i} className={`${cell} py-1.5 text-base text-lime`}>
                            {n}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {k.class === "magic-user" && level >= 5 && level <= 9 && (
                <p className="text-xs text-subtle">
                  The matrix prints magic-user rows 4-6 and 5-9. Jay&apos;s ruling: 5th and 6th level use the 4-6 row, and 5-9 is a
                  misprint for 7-9.
                </p>
              )}
              <p className="text-xs text-subtle">
                {k.class === "thief" ? "Thieves use the cleric's row (WW p. 20). " : ""}
                Strength bonuses and penalties{strMod === null ? "" : ` (${formatModifier(strMod)} here)`} apply to melee rolls,
                Dexterity{dexMod === null ? "" : ` (${formatModifier(dexMod)} here)`} to missile rolls (WW p. 5).
                {k.class === "thief" ? " Attacking unnoticed from behind: +4 to hit and double damage (WW p. 9)." : ""}
                {k.class === "fighting-man" ? " A natural 20 does double damage (WW p. 7)." : ""}
              </p>
            </Panel>

            {k.class === "thief" && (
              <Panel title={`Thief skills${whose}`} aside="Woundwort's Warren p. 9">
                <ul className="grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-2 text-sm">
                  {thiefSkills(level).map((s) => (
                    <li key={s.key} className="flex items-center justify-between gap-2 rounded-xl bg-surface-2 px-3 py-2">
                      <span>
                        {s.name} <span className="text-xs text-subtle">{s.kind}</span>
                      </span>
                      <span className={`font-mono text-lg ${s.value === null ? "text-subtle" : ""}`}>{s.value ?? "-"}</span>
                    </li>
                  ))}
                </ul>
                <p className="text-xs text-subtle">
                  2d6 skills: the roll needed, adjusted by the Dexterity {dexMod === null ? "modifier" : formatModifier(dexMod)}. d6
                  skills: the range that succeeds. A dash means not yet. A failed Read Magic roll misreads the scroll, with a backfire
                  or unexpected result.
                </p>
              </Panel>
            )}

            {k.class === "cleric" && (
              <Panel title={`Affecting undead on 2d6${whose}`} aside="Woundwort's Warren p. 8">
                {undeadOk === false ? (
                  <p className="text-sm text-soft">
                    Neutral clerics can&apos;t affect undead or demon-types. Declaring for Law or Chaos gives the power at once.
                  </p>
                ) : (
                  <TurningGroups level={level} chaotic={alignment === "chaotic"} bonus={patronTurnBonus(deity)} />
                )}
              </Panel>
            )}
          </Fragment>
        );
      })}
    </>
  );
}

type AmmoProps = { ammo: Record<string, SupplyTarget[]>; characterId: string; canUse: boolean };

function WeaponsSection({ weapons, ...ammoProps }: { weapons: WeaponTable } & AmmoProps) {
  const { rows, unknown, notes } = weapons;
  // Each row with the weapon it belongs to, whose name opens the weapon window.
  const pairs = weapons.weapons.flatMap((w) => w.rows.map((r) => ({ r, w })));
  if (rows.length === 0 && unknown.length === 0) {
    return (
      <Panel title="Weapons" aside={WEAPONS_SOURCE}>
        <p className="text-sm text-muted">No weapons carried. Weapons in the gear list show here with damage and range.</p>
      </Panel>
    );
  }
  const th = "px-2 py-1 font-normal";
  return (
    <Panel title="Weapons" aside={WEAPONS_SOURCE} className="min-w-0">
      {rows.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-subtle">
                <th className={th}>Weapon</th>
                <th className={th}>Size</th>
                <th className={th}>Damage</th>
                <th className={th}>Use</th>
                <th className={`${th} text-center`}>To hit</th>
                <th className={`${th} text-center`}>Short</th>
                <th className={`${th} text-center`}>Medium</th>
                <th className={`${th} text-center`}>Long</th>
              </tr>
            </thead>
            <tbody>
              {pairs.map(({ r, w }, i) => (
                <WeaponRowView key={`${r.name}-${r.use}-${i}`} row={r} weapon={w} {...ammoProps} />
              ))}
            </tbody>
          </table>
        </div>
      )}
      {unknown.length > 0 && (
        <p className="text-xs text-amber">
          Not on the WW p. 21 damage table, so not shown: {unknown.join(", ")}. Jay can say what they count as.
        </p>
      )}
      <ul className="flex flex-col gap-0.5 text-xs text-subtle">
        {rows.length > 0 && <li>Tap a weapon&apos;s name to see how its to hit and damage add up.</li>}
        {notes.map((n) => (
          <li key={n}>{n}</li>
        ))}
      </ul>
    </Panel>
  );
}

function WeaponRowView({ row: r, weapon, ammo, characterId, canUse }: { row: WeaponRow; weapon: WeaponView } & AmmoProps) {
  const td = "px-2 py-1 whitespace-nowrap";
  // A missile row shows what the launcher shoots; a thrown row shows the weapon when it is used up (darts).
  const shots = r.use === "melee" || !weapon.itemId ? [] : (ammo[weapon.itemId] ?? []);
  return (
    <>
      <tr className="border-t border-rule">
        <td className={td}>
          <WeaponName weapon={weapon} className="max-w-48 truncate" />
        </td>
        <td className={`${td} font-mono`}>{r.size ?? "-"}</td>
        <td className={`${td} font-mono`}>
          {r.damage}
          {r.damageFrom && <span className="ml-1 font-sans text-xs text-subtle">{r.damageFrom}</span>}
        </td>
        <td className={td}>{USE_LABEL[r.use]}</td>
        <td className={`${td} text-center font-mono`}>{formatModifier(r.toHit)}</td>
        {[0, 1, 2].map((i) => (
          <td key={i} className={`${td} text-center font-mono`}>
            {r.ranges ? r.ranges[i] : "-"}
          </td>
        ))}
      </tr>
      {(shots.length > 0 || (r.use === "missile" && r.damageFrom)) && (
        <tr>
          <td colSpan={8} className="px-2 pb-1.5">
            <AmmoLine row={r} shots={shots} characterId={characterId} canUse={canUse} />
          </td>
        </tr>
      )}
      {r.notes.length > 0 && (
        <tr>
          <td colSpan={8} className="px-2 pb-1.5">
            {r.notes.map((n) => (
              <p key={n.text} className={`text-xs ${n.tone === "amber" ? "text-amber" : "text-subtle"}`}>
                {n.text}
              </p>
            ))}
          </td>
        </tr>
      )}
    </>
  );
}

/** What's left to shoot or throw, each with its own button (WW p. 17 packs). The books say nothing on picking ammunition up again. */
function AmmoLine({ row: r, shots, characterId, canUse }: { row: WeaponRow; shots: SupplyTarget[]; characterId: string; canUse: boolean }) {
  if (shots.length === 0) return <p className="text-xs text-amber">No {r.damageFrom}s carried.</p>;
  const verb = r.use === "missile" ? "Shoot" : "Throw";
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1.5">
      {shots.map((t) => (
        <li key={t.itemId} className="flex items-center gap-2 text-[13px] text-muted">
          <span>
            {t.supply.unit ? countLabel(t.supply, piecesLeft(t, t.supply)) : `${piecesLeft(t, t.supply)} ${t.name}`} left
            {shots.length > 1 && t.supply.unit && <span className="text-subtle"> ({t.name})</span>}
          </span>
          {canUse && <UseButton characterId={characterId} target={t} verb={verb} />}
        </li>
      ))}
    </ul>
  );
}

/**
 * The cleric's row of the Affecting Undead Table (WW p. 8), grouped by result
 * so the player reads what happens instead of decoding T, D and dashes.
 */
function TurningGroups({ level, chaotic, bonus }: { level: number; chaotic: boolean; bonus: number }) {
  const g = turningGroups(level);
  type Item = { name: string; hd: number; needed?: number };
  const groups: { key: string; label: string; items: Item[]; tone: string }[] = [
    { key: "dispel", label: "Dispelled (D)", items: g.dispel, tone: "text-lime" },
    { key: "turn", label: "Turned (T)", items: g.turn, tone: "text-lime" },
    { key: "roll", label: "Roll 2d6", items: g.roll, tone: "" },
    { key: "none", label: "No effect", items: g.none, tone: "text-subtle" },
  ].filter((x) => x.items.length > 0);
  return (
    <>
      <dl className="flex max-w-xl flex-col divide-y divide-rule text-sm">
        {groups.map((grp) => (
          <div key={grp.key} className="flex flex-col gap-1.5 py-2.5 sm:flex-row sm:gap-4">
            <dt className={`flex-none font-semibold sm:w-40 ${grp.tone}`}>{grp.label}</dt>
            <dd className="flex flex-wrap gap-1.5">
              {grp.items.map((u) => (
                <span
                  key={u.name}
                  className={`inline-flex items-baseline gap-1.5 rounded-lg border border-line px-2 py-0.5 ${
                    grp.key === "none" ? "text-subtle" : ""
                  }`}
                >
                  {u.name}
                  <span className="text-xs text-subtle">{u.hd} HD</span>
                  {u.needed !== undefined && (
                    <span className="text-amber">
                      needs <span className="font-mono font-semibold">{u.needed - bonus}</span>
                      {bonus > 0 && <span className="text-xs text-subtle"> ({u.needed} on the table)</span>}
                    </span>
                  )}
                </span>
              ))}
            </dd>
          </div>
        ))}
      </dl>
      <ul className="flex list-disc flex-col gap-1 pl-4 text-xs text-subtle">
        {bonus > 0 && <li>Ashan&apos;s patronage adds +{bonus} to every turning roll, so each number needed is {bonus} lower (Jay&apos;s ruling).</li>}
        {chaotic && <li>As a chaotic priest you neutralize or command undead instead of turning or dispelling them.</li>}
        <li>
          Demon-types of 9 HD or less count as 3 levels higher than their undead equivalent, so a 2 HD demon uses the Wight
          line. Only 1-3 demons are affected.
        </li>
        <li>Demons of 10 HD or more can&apos;t be affected.</li>
      </ul>
    </>
  );
}
