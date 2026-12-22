import {
  type ComponentType,
  Fragment,
  type ReactNode,
  type Ref,
  useCallback,
  useEffect,
  useRef,
} from "react";
import type { IconName } from "../icons";
import type { CollapseEvent, PiperunAppShell } from "../shell";

// ShellLinkProps are what the shell hands the app's link component: it
// renders an anchor to href and passes every other prop on to it, slot
// and aria-current included, which the shell reads.
export type ShellLinkProps = {
  href: string;
  slot?: string;
  className?: string;
  title?: string;
  children?: ReactNode;
  "aria-current"?: "page";
  "aria-label"?: string;
  "data-label"?: string;
  "data-note"?: string;
};
export type ShellLink = ComponentType<ShellLinkProps>;

const PlainLink: ShellLink = (props) => <a {...props} />;

// A ShellEntry is one of the app's places. Every word is the app's.
export type ShellEntry = {
  id: string;
  label: string;
  href: string;
  // icon marks it in the phone menu, at 20 pixels, and in the bar, at 16,
  // when the shell's barIcons is on.
  icon?: IconName;
  // mark is drawn before the label under More and in the phone menu (and
  // the bar, with barIcons), in place of icon: a page's own logo.
  mark?: ReactNode;
  // badge follows the label in the bar, such as a live count; it reads
  // var(--shell-fg) and var(--shell-bg) for the ground it is on.
  badge?: ReactNode;
  // note is the badge's words, shown under More and in the phone menu in
  // its place: "3 waiting".
  note?: string;
  // more keeps the entry under More, after the entries that didn't fit,
  // and in a group of its own in the phone menu: pages added at runtime.
  more?: boolean;
  // where shows it only in the bar or only in the phone menu (Home, Search).
  where?: "bar" | "menu";
};

// ShellCreate is New: a button in the bar whose menu lists links, and a
// row in the phone menu that opens them as buttons.
export type ShellCreate = {
  // label is New's word; menuLabel names its menu ("Create new").
  label: string;
  menuLabel?: string;
  // short is a link's word on its button in the phone menu
  // ("Repository" for "New repository"); icon its mark there.
  links: { href: string; label: string; short?: string; icon?: IconName }[];
};

export type AppShellLabels = {
  // nav names the bar's navigation, menu the burger and the phone menu.
  nav: string;
  menu: string;
  more: string;
  // close names the X that closes the bar's menus.
  close: string;
  // account names the phone menu's profile button ("Account menu"); the
  // profile's words follow it.
  account?: string;
};

export type AppShellProps = {
  labels: AppShellLabels;
  // brand is the logo's link, at the start of the bar.
  brand: ReactNode;
  entries?: ShellEntry[];
  // current is the id of the entry for this page, marked and always shown.
  current?: string;
  // switcher sits beside the brand: what finds and switches the place shown.
  switcher?: ReactNode;
  // status follows the navigation and stays beside the burger on a phone.
  status?: ReactNode;
  // actions sit before New and the account on a wide screen only: search, help.
  actions?: ReactNode;
  // account ends the bar on a wide screen: the account's menu, or Sign in.
  account?: ReactNode;
  // menuAccount ends the phone menu: the account's links, the theme and
  // language, Sign out; with accountFirst it opens it, above the places.
  menuAccount?: ReactNode;
  // menuProfile is who is signed in (avatar, name, handle), with nothing
  // to press in it. Given, it is the button that opens menuAccount in
  // place under it; signed out, leave it out and menuAccount shows as is.
  menuProfile?: ReactNode;
  accountFirst?: boolean;
  // menuPrimary is the phone menu's one primary action, such as Sign in.
  menuPrimary?: ReactNode;
  create?: ShellCreate;
  // barIcons draws each entry's icon (or mark) before its label in the
  // bar too; off, the bar shows words alone and icons only mark the
  // phone menu's rows.
  barIcons?: boolean;
  // breakpoint is the width, in pixels, from which the bar shows its
  // entries (900 unless set).
  breakpoint?: number;
  // sticky keeps the bar at the top: always (the default), only while it
  // is unfolded (wide), or never (none).
  sticky?: "always" | "wide" | "none";
  // here is the page's address: the phone menu and the bar's menus close
  // when it changes, as on the browser's Back.
  here?: string;
  Link?: ShellLink;
  onCollapse?: (collapsed: boolean) => void;
  onToggle?: (open: boolean) => void;
  id?: string;
  className?: string;
  ref?: Ref<PiperunAppShell>;
};

// AppShell is piperun-app-shell from data: it renders each entry into the
// bar and into the phone menu, New into the bar's menu and the phone
// menu's row, and each part into its slot, with the app's link component.
export function AppShell({
  labels,
  brand,
  entries = [],
  current,
  switcher,
  status,
  actions,
  account,
  menuAccount,
  menuProfile,
  menuPrimary,
  create,
  barIcons = false,
  accountFirst = false,
  breakpoint,
  sticky,
  here,
  Link = PlainLink,
  onCollapse,
  onToggle,
  id,
  className,
  ref,
}: AppShellProps) {
  const el = useRef<PiperunAppShell | null>(null);
  const attach = useCallback(
    (node: PiperunAppShell | null) => {
      el.current = node;
      if (typeof ref === "function") return ref(node);
      if (ref) ref.current = node;
    },
    [ref],
  );

  // A new address closes the menus, also when no link in them was followed.
  // biome-ignore lint/correctness/useExhaustiveDependencies: closes on every new address
  useEffect(() => {
    el.current?.close();
  }, [here]);

  const collapse = useCallback(
    (e: CollapseEvent) => onCollapse?.(e.detail.collapsed),
    [onCollapse],
  );
  const toggle = useCallback((e: ToggleEvent) => onToggle?.(e.newState === "open"), [onToggle]);

  const at = (e: ShellEntry) => (e.id === current ? ("page" as const) : undefined);
  // Where some rows have a mark, a row without one keeps its column, so
  // the words line up.
  const marked = entries.some((e) => e.mark || e.icon);
  const mark = (e: ShellEntry) =>
    e.mark ??
    (e.icon ? (
      <piperun-icon name={e.icon} size={20} />
    ) : marked ? (
      <span aria-hidden="true" style={{ flex: "none", width: 20 }} />
    ) : null);
  const note = (text: string) => (
    <span
      style={{
        marginInlineStart: "auto",
        fontSize: "0.875rem",
        fontWeight: 400,
        color: "var(--muted)",
      }}
    >
      {text}
    </span>
  );
  // In the bar an entry without one keeps no room for it: the words follow
  // each other, not a column.
  const barMark = (e: ShellEntry) =>
    barIcons ? (e.mark ?? (e.icon ? <piperun-icon name={e.icon} size={16} /> : null)) : null;
  const bar = entries.filter((e) => e.where !== "menu");
  const menu = entries.filter((e) => e.where !== "bar");
  const row = (e: ShellEntry) => (
    <Link key={`menu-${e.id}`} slot="menu" href={e.href} aria-current={at(e)}>
      {mark(e)}
      <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>{e.label}</span>
      {e.note ? note(e.note) : e.badge}
    </Link>
  );
  const extra = menu.filter((e) => e.more);

  return (
    <piperun-app-shell
      ref={attach}
      id={id}
      className={className}
      label={labels.nav}
      menu-label={labels.menu}
      more-label={labels.more}
      close-label={labels.close}
      account-label={labels.account}
      new-label={create?.label}
      new-menu-label={create?.menuLabel}
      breakpoint={breakpoint}
      sticky={sticky}
      account-first={accountFirst || undefined}
      onpiperun-collapse={collapse}
      ontoggle={toggle}
    >
      <div slot="brand">{brand}</div>
      {switcher && <div slot="switcher">{switcher}</div>}
      {bar.map((e) =>
        e.more ? (
          <Link
            key={`bar-${e.id}`}
            slot="more"
            href={e.href}
            aria-current={at(e)}
            data-note={e.note}
          >
            {mark(e)}
            <span>{e.label}</span>
            {e.note && note(e.note)}
          </Link>
        ) : (
          <Link
            key={`bar-${e.id}`}
            slot="nav"
            href={e.href}
            aria-current={at(e)}
            data-label={e.label}
            data-note={e.note}
          >
            {barMark(e)}
            {e.label}
            {e.badge}
          </Link>
        ),
      )}
      {status && <div slot="status">{status}</div>}
      {actions && <div slot="actions">{actions}</div>}
      {create?.links.map((l) => (
        <Link key={`new-${l.href}`} slot="new" href={l.href}>
          {l.icon && <piperun-icon name={l.icon} size={18} />}
          {l.label}
        </Link>
      ))}
      {account && <div slot="account">{account}</div>}
      {menu.filter((e) => !e.more).map(row)}
      {extra.length > 0 && (
        <Fragment key="more">
          <p slot="menu" data-heading="">
            {labels.more}
          </p>
          {extra.map(row)}
        </Fragment>
      )}
      {create?.links.map((l) => (
        <Link key={`menu-new-${l.href}`} slot="menu-new" href={l.href} aria-label={l.label}>
          {l.icon && <piperun-icon name={l.icon} size={20} />}
          <span>{l.short ?? l.label}</span>
        </Link>
      ))}
      {menuPrimary && <div slot="menu-primary">{menuPrimary}</div>}
      {menuProfile && <div slot="menu-profile">{menuProfile}</div>}
      {menuAccount && <div slot="menu-account">{menuAccount}</div>}
    </piperun-app-shell>
  );
}
