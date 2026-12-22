// The app shell as an app drives it, through the React wrapper, for the
// showcase and the browser tests. The page moves by the history API as a
// router does; a reload would lose window.shellPage. Query switches:
// dir=rtl (Hebrew words), many (entries past a wide bar), long (a long
// Japanese entry), empty (no entries: someone in no tenant), extra (pages
// that stay under More), bp=<px> (the breakpoint), sticky=wide|none,
// start=<page>, nonew (no New), longnew (New's words too long for buttons), crowded
// (an account block that leaves the entries no room), switcher, baricons (the
// entries' icons in the bar too), accountfirst (the account above the menu's
// places), signedout (Sign in, no profile), theme=dark.
import "./fonts";
import "../../src/index";
import { type ReactNode, StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { AppShell, type ShellEntry, type ShellLink } from "../../src/react/index";

const q = new URLSearchParams(location.search);
const rtl = q.get("dir") === "rtl";
document.documentElement.dir = rtl ? "rtl" : "ltr";
document.documentElement.lang = rtl ? "he" : "en";
document.documentElement.dataset.theme = q.get("theme") === "dark" ? "dark" : "light";

const shown = window as unknown as { shellPage: string; shellMoves: string[] };
shown.shellPage = "loaded";
shown.shellMoves = [];

const words = rtl
  ? {
      nav: "ראשי",
      menu: "תפריט",
      more: "עוד",
      close: "סגירה",
      new: "חדש",
      newMenu: "יצירת חדש",
      pipelines: "צינורות",
      queue: "תור",
      triggers: "טריגרים",
      environments: "סביבות",
      nodes: "צמתים",
      settings: "הגדרות",
      home: "בית",
      waiting: (n: number) => `${n} ממתינות`,
      repo: "מאגר חדש",
      repoShort: "מאגר",
      org: "ארגון חדש",
      orgShort: "ארגון",
      group: "קבוצה חדשה",
      groupShort: "קבוצה",
      signOut: "יציאה",
      account: "תפריט החשבון",
      signIn: "כניסה",
      profile: "הפרופיל שלך",
      theme: "ערכת צבעים",
      addPage: "הוספת דף",
      badge: "תג",
    }
  : {
      nav: "Main",
      menu: "Menu",
      more: "More",
      close: "Close",
      new: "New",
      newMenu: "Create new",
      pipelines: "Pipelines",
      queue: "Queue",
      triggers: "Triggers",
      environments: "Environments",
      nodes: "Nodes",
      settings: "Settings",
      home: "Home",
      waiting: (n: number) => `${n} waiting`,
      repo: "New repository",
      repoShort: "Repository",
      org: "New organization",
      orgShort: "Organization",
      group: "New group",
      groupShort: "Group",
      signOut: "Sign out",
      account: "Account menu",
      signIn: "Sign in",
      profile: "Your profile",
      theme: "Theme",
      addPage: "Add a page",
      badge: "Badge",
    };

const base = new URL("./", location.href).pathname;
// start=<page> opens on that page, as a deep link would.
const start = q.get("start");
if (start) history.replaceState(null, "", `${base}shell/${start}${location.search}`);
const pageOf = () =>
  location.pathname.startsWith(`${base}shell/`)
    ? location.pathname.slice(`${base}shell/`.length)
    : "pipelines";

// Link moves the page through the history API on a plain click, as a
// router's link does, and tells the page it moved.
const Link: ShellLink = ({ href, ...rest }) => (
  <a
    {...rest}
    href={href}
    onClick={(e) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      history.pushState(null, "", `${href}${location.search}`);
      shown.shellMoves.push(href);
      dispatchEvent(new Event("shell-move"));
    }}
  />
);

function useHere(): string {
  const [here, setHere] = useState(pageOf());
  useEffect(() => {
    const moved = () => setHere(pageOf());
    addEventListener("popstate", moved);
    addEventListener("shell-move", moved);
    return () => {
      removeEventListener("popstate", moved);
      removeEventListener("shell-move", moved);
    };
  }, []);
  return here;
}

const count = (n: number, said: string): ReactNode => (
  <span className="count" title={said}>
    <span aria-hidden="true">{n}</span>
    <span className="sr">{said}</span>
  </span>
);

function App() {
  const here = useHere();
  const [added, setAdded] = useState<string[]>([]);
  const [badged, setBadged] = useState(false);
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [crowded, setCrowded] = useState(q.has("crowded"));
  const signedOut = q.has("signedout");

  const at = (id: string) => `shell/${id}`;
  const many = q.has("many");
  const entries: ShellEntry[] = q.has("empty")
    ? []
    : [
        { id: "home", label: words.home, href: at("home"), icon: "home", where: "menu" },
        { id: "pipelines", label: words.pipelines, href: at("pipelines"), icon: "pipeline" },
        {
          id: "queue",
          label: words.queue,
          href: at("queue"),
          icon: "clock",
          badge: count(3, words.waiting(3)),
          note: words.waiting(3),
        },
        { id: "triggers", label: words.triggers, href: at("triggers"), icon: "trigger" },
        ...(q.has("long")
          ? [
              {
                id: "long",
                label: "長いページの名前はここで折り返さずに表示されます",
                href: at("long"),
              },
            ]
          : []),
        { id: "environments", label: words.environments, href: at("environments"), icon: "server" },
        ...(many
          ? ["deployments", "artifacts", "secrets", "audit-log", "insights", "workflows"].map(
              (id) => ({ id, label: id.replace("-", " "), href: at(id) }),
            )
          : []),
        ...added.map((id) => ({ id, label: id, href: at(id) })),
        {
          id: "nodes",
          label: words.nodes,
          href: at("nodes"),
          icon: "server",
          ...(badged && { badge: count(2, "2 offline"), note: "2 offline" }),
        },
        { id: "settings", label: words.settings, href: at("settings"), icon: "settings" },
        ...(q.has("extra")
          ? [
              { id: "plugin-a", label: "Grafana", href: at("plugin-a"), more: true },
              { id: "plugin-b", label: "Sentry", href: at("plugin-b"), more: true },
            ]
          : []),
      ];

  return (
    <>
      <AppShell
        labels={{
          nav: words.nav,
          menu: words.menu,
          more: words.more,
          close: words.close,
          account: words.account,
        }}
        Link={Link}
        here={here}
        current={here}
        barIcons={q.has("baricons")}
        accountFirst={q.has("accountfirst")}
        breakpoint={q.has("bp") ? Number(q.get("bp")) : undefined}
        sticky={(q.get("sticky") as "wide" | "none" | null) ?? undefined}
        brand={
          <Link href={at("pipelines")} aria-label={`${words.home}, piperun`}>
            <span className="brand">
              <span className="mark" />
              <b>piperun</b>
            </span>
          </Link>
        }
        switcher={
          q.has("switcher") ? (
            <button type="button" className="switcher" aria-label="mara-k/platform-services">
              <span>mara-k/platform-services</span>
            </button>
          ) : undefined
        }
        entries={entries}
        status={
          <a href="#status" aria-label="4/4 workers take work">
            <piperun-status status="passed">4/4</piperun-status>
          </a>
        }
        actions={
          <button type="button" className="bar-button" aria-label="Help">
            ?
          </button>
        }
        create={
          q.has("nonew")
            ? undefined
            : {
                label: words.new,
                menuLabel: words.newMenu,
                links: [
                  { href: at("new-repo"), label: words.repo, short: words.repoShort, icon: "repo" },
                  {
                    href: at("new-group"),
                    label: words.group,
                    short: words.groupShort,
                    icon: "folder",
                  },
                  { href: at("new-org"), label: words.org, short: words.orgShort, icon: "org" },
                  ...(q.has("longnew")
                    ? [
                        {
                          href: at("new-workspace"),
                          label: "New development workspace",
                          short: "Development workspace",
                          icon: "terminal" as const,
                        },
                      ]
                    : []),
                ],
              }
        }
        account={
          <button type="button" className="bar-button" id="account">
            {crowded
              ? "mara-kowalczyk-lindqvist · administrator · Acme Platform Engineering International Holdings, Central and Eastern Europe"
              : "mara · admin · Acme"}
          </button>
        }
        menuPrimary={
          signedOut ? (
            <a href="#sign-in" className="bar-button sign-in">
              {words.signIn}
            </a>
          ) : undefined
        }
        menuProfile={
          signedOut ? undefined : (
            <>
              <span className="avatar" aria-hidden="true">
                MA
              </span>
              <span className="who">
                <b>mara</b>
                <small>mara · admin · Acme</small>
              </span>
            </>
          )
        }
        menuAccount={
          <div className="account-items">
            {!signedOut && <Link href={at("profile")}>{words.profile}</Link>}
            <label>
              {words.theme}
              <select defaultValue="system">
                <option value="system">System</option>
                <option value="light">Light</option>
                <option value="dark">Dark</option>
              </select>
            </label>
            {!signedOut && (
              <button type="button" className="bar-button" style={{ borderColor: "var(--fg)" }}>
                {words.signOut}
              </button>
            )}
          </div>
        }
        onToggle={setOpen}
        onCollapse={setCollapsed}
      />
      <main className="page" id="main">
        <h1 id="title">{here}</h1>
        <p>
          <output id="state">{`open=${open} collapsed=${collapsed}`}</output>
        </p>
        <div className="controls">
          <button
            type="button"
            id="add"
            onClick={() => setAdded((a) => [...a, `page-${a.length + 1}`])}
          >
            {words.addPage}
          </button>
          <button type="button" id="uncrowd" onClick={() => setCrowded(false)}>
            Shorten the account
          </button>
          <button type="button" id="badge" onClick={() => setBadged((b) => !b)}>
            {words.badge}
          </button>
        </div>
        <piperun-nav-tabs label="Repository" sticky>
          {[
            "code",
            "issues",
            "pulls",
            "actions",
            "projects",
            "wiki",
            "security",
            "insights",
            "settings",
          ].map((t) => (
            <a key={t} href={`#${t}`} aria-current={t === "pulls" ? "page" : undefined}>
              {t}
            </a>
          ))}
        </piperun-nav-tabs>
        <div className="filler">
          {Array.from({ length: 30 }, (_, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: filler paragraphs that never move
            <p key={i}>
              Paragraph {i + 1}: the page scrolls under the bar, and the tabs stick below it.
            </p>
          ))}
        </div>
      </main>
    </>
  );
}

const root = document.getElementById("app");
if (root)
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
