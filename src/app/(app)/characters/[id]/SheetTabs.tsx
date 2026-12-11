"use client";

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { phoneBar, type SheetTab, type TabId } from "@/lib/sheet-tabs";

type Tabs = {
  tab: TabId;
  tabs: SheetTab[];
  select: (id: TabId) => void;
  /** Sits just above the pinned bar, so a tab change can scroll back to it. */
  anchor: RefObject<HTMLDivElement | null>;
};

const TabsContext = createContext<Tabs | null>(null);

function useTabs(): Tabs {
  const tabs = useContext(TabsContext);
  if (!tabs) throw new Error("Sheet tab parts must sit inside SheetTabs.");
  return tabs;
}

/**
 * Holds which tab of the sheet is open. Every tab's panels are rendered by the
 * server and stay mounted, so a switch is instant and a half-typed form keeps
 * its text. The open tab is kept in `?tab=`, so a reload or a shared link
 * comes back to it.
 */
export function SheetTabs({ tabs, initial, children }: { tabs: SheetTab[]; initial: TabId; children: ReactNode }) {
  const [picked, setPicked] = useState<TabId>(initial);
  // A tab can go away while the page is open (the notes deleted by someone else): fall back to the first.
  const tab = tabs.some((t) => t.id === picked) ? picked : tabs[0].id;
  const first = tabs[0].id;
  const anchor = useRef<HTMLDivElement | null>(null);

  // Keep the address in step, also after an action sent the page back without `?tab=`.
  useEffect(() => {
    const url = new URL(window.location.href);
    if ((url.searchParams.get("tab") ?? first) === tab) return;
    if (tab === first) url.searchParams.delete("tab");
    else url.searchParams.set("tab", tab);
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
  });

  const select = (id: TabId) => {
    setPicked(id);
    // Scrolled past the pinned bar: bring the page back so the new tab starts at its top.
    const el = anchor.current;
    if (el && el.getBoundingClientRect().top < 0) el.scrollIntoView({ block: "start" });
  };

  return <TabsContext.Provider value={{ tab, tabs, select, anchor }}>{children}</TabsContext.Provider>;
}

/** Marks where the pinned bar starts. Put it right above the bar. */
export function TabsAnchor() {
  const { anchor } = useTabs();
  return <div ref={anchor} aria-hidden="true" />;
}

const noteTone = (t: SheetTab) => (t.tone === "amber" ? "text-amber" : "text-subtle");

/** The tab bar on a wide screen. Arrow keys, Home and End move along it. */
export function TabBar() {
  const { tab, tabs, select } = useTabs();
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const i = tabs.findIndex((t) => t.id === tab);
    const next =
      e.key === "ArrowRight"
        ? tabs[(i + 1) % tabs.length]
        : e.key === "ArrowLeft"
          ? tabs[(i - 1 + tabs.length) % tabs.length]
          : e.key === "Home"
            ? tabs[0]
            : e.key === "End"
              ? tabs[tabs.length - 1]
              : null;
    if (!next) return;
    e.preventDefault();
    select(next.id);
    document.getElementById(`sheet-tab-${next.id}`)?.focus();
  };
  return (
    <div role="tablist" aria-label="Parts of the sheet" onKeyDown={onKeyDown} className="hidden gap-1 overflow-x-auto sm:flex">
      {tabs.map((t) => {
        const on = t.id === tab;
        return (
          <button
            key={t.id}
            id={`sheet-tab-${t.id}`}
            type="button"
            role="tab"
            aria-selected={on}
            aria-controls={`sheet-panel-${t.id}`}
            tabIndex={on ? 0 : -1}
            onClick={() => select(t.id)}
            className={`min-h-11 flex-none border-b-[3px] px-4 text-[15px] whitespace-nowrap -outline-offset-2 ${
              on ? "border-lime font-semibold text-parchment-2" : "border-transparent text-muted hover:text-parchment"
            }`}
          >
            {t.label}
            {t.note && <span className={on && !t.tone ? "text-muted" : noteTone(t)}> · {t.note}</span>}
          </button>
        );
      })}
    </div>
  );
}

const ICONS: Record<TabId | "more", ReactNode> = {
  play: <path d="M14.5 4H20v5.5L9 20.5 3.5 15zM5 19l-2 2M13 7l4 4" />,
  spells: <path d="M12 3l2.2 6.3L20.5 12l-6.3 2.7L12 21l-2.2-6.3L3.5 12l6.3-2.7z" />,
  gear: <path d="M6 8h12l1 12H5zM9 8V6a3 3 0 0 1 6 0v2" />,
  levels: <path d="M4 18l5-5 4 4 7-9M15 8h5v5" />,
  notes: <path d="M6 4h12v16H6zM9 9h6M9 13h6" />,
  rolls: <path d="M5 5h14v14H5zM9 9h.01M15 15h.01M15 9h.01M9 15h.01" />,
  gm: <path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z" />,
  more: <path d="M5 12h.01M12 12h.01M19 12h.01" />,
};

function BarButton({
  icon,
  label,
  on,
  flag,
  onClick,
}: {
  icon: TabId | "more";
  label: string;
  on: boolean;
  /** Said after the label when a tab under this button asks for attention. */
  flag?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={on}
      onClick={onClick}
      className={`flex min-h-14 flex-1 flex-col items-center justify-center gap-1 text-[13px] -outline-offset-2 ${
        on ? "font-semibold text-lime" : "text-muted"
      }`}
    >
      <span className="relative">
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={icon === "more" ? 3 : 2}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          {ICONS[icon]}
        </svg>
        {flag && <span aria-hidden="true" className="absolute -top-1 -right-1.5 size-2 rounded-full bg-amber" />}
      </span>
      <span>
        {label}
        {flag && <span className="sr-only">, {flag}</span>}
      </span>
    </button>
  );
}

/**
 * The tab bar on a phone, at the bottom in thumb reach, where the rest of the
 * app keeps its main links (the sheet's Nav leaves its own bar out). It holds
 * five buttons; with more tabs the last is "More", and its tabs show together.
 * `data-tabbar` makes globals.css leave room under the page.
 */
export function PhoneTabBar() {
  const { tab, tabs, select } = useTabs();
  const { bar, more } = phoneBar(tabs);
  const flagged = more.find((t) => t.tone);
  return (
    <nav
      aria-label="Parts of the sheet"
      data-tabbar
      className="fixed inset-x-0 bottom-0 z-40 border-t border-rule bg-ink-2 pb-[env(safe-area-inset-bottom)] sm:hidden"
    >
      <div role="tablist" className="flex">
        {bar.map((t) => (
          <BarButton key={t.id} icon={t.id} label={t.short} on={t.id === tab} flag={t.tone ? t.note : undefined} onClick={() => select(t.id)} />
        ))}
        {more.length > 0 && (
          <BarButton
            icon="more"
            label="More"
            on={more.some((t) => t.id === tab)}
            flag={flagged ? `${flagged.label}: ${flagged.note}` : undefined}
            onClick={() => select(more[0].id)}
          />
        )}
      </div>
    </nav>
  );
}

/**
 * One tab's panels. Hidden unless its tab is open; on a phone the tabs under
 * "More" show together. Renders nothing when the sheet has no such tab.
 */
export function TabPanel({ id, children }: { id: TabId; children: ReactNode }) {
  const { tab, tabs } = useTabs();
  const mine = tabs.find((t) => t.id === id);
  if (!mine) return null;
  const { more } = phoneBar(tabs);
  const together = more.some((t) => t.id === id) && more.some((t) => t.id === tab);
  const show = tab === id ? "flex" : together ? "flex sm:hidden" : "hidden";
  return (
    <div id={`sheet-panel-${id}`} role="tabpanel" aria-label={mine.label} className={`${show} min-w-0 flex-col gap-5`}>
      {children}
    </div>
  );
}

/** A button that opens a tab, for the numbers above the tabs whose detail lives in one. Plain content when the sheet has no such tab. */
export function TabJump({ to, label, className = "", children }: { to: TabId; label: string; className?: string; children: ReactNode }) {
  const { tabs, select } = useTabs();
  if (!tabs.some((t) => t.id === to)) return <div className={className}>{children}</div>;
  return (
    <button type="button" aria-label={label} onClick={() => select(to)} className={`cursor-pointer text-left hover:border-lime ${className}`}>
      {children}
    </button>
  );
}

/**
 * A number above the tabs that opens a window with how it adds up. The window's
 * content is rendered by the server and passed in.
 */
export function VitalWindow({
  label,
  className = "",
  tile,
  children,
}: {
  /** Names the button and the window: "Armor class 7". */
  label: string;
  className?: string;
  tile: ReactNode;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={`${label}. How it adds up`}
        onClick={() => setOpen(true)}
        className={`cursor-pointer text-left hover:border-lime ${className}`}
      >
        {tile}
      </button>
      {open && (
        <Window label={label} onClose={() => setOpen(false)}>
          {children}
        </Window>
      )}
    </>
  );
}

function Window({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (el && !el.open) el.showModal();
  }, []);
  const close = () => ref.current?.close();
  return (
    <dialog
      ref={ref}
      aria-label={label}
      onClose={onClose}
      // A tap on the backdrop lands on the dialog itself; taps inside land on its content.
      onClick={(e) => e.target === e.currentTarget && close()}
      className="m-auto max-h-[85vh] w-[min(34rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-line-2 bg-ink-2 p-0 text-left text-base text-parchment backdrop:bg-ink/75"
    >
      <div className="flex max-h-[85vh] flex-col gap-3 overflow-y-auto p-3">
        {children}
        <button
          type="button"
          onClick={close}
          className="min-h-11 self-end rounded-xl border border-line-2 px-4 text-sm font-semibold text-soft hover:border-lime"
        >
          Close
        </button>
      </div>
    </dialog>
  );
}
