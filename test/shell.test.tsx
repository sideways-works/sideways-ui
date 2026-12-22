import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import "../src/index";
import { type CollapseEvent, fitBar, type PiperunAppShell } from "../src/index";
import { AppShell, type AppShellProps, type ShellLink } from "../src/react";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const shadow = (el: Element) => {
  if (!el.shadowRoot) throw new Error(`${el.localName} has no shadow root`);
  return el.shadowRoot;
};
const microtask = () => new Promise((r) => queueMicrotask(() => r(null)));

afterEach(async () => {
  await act(async () => {
    document.body.innerHTML = "";
  });
  document.documentElement.style.removeProperty("--bar-h");
  document.documentElement.style.overflow = "";
});

describe("fitBar", () => {
  it("shows everything that fits, with no More", () => {
    expect(fitBar({ widths: [50, 60, 70], room: 180, more: 40 })).toEqual({
      shown: [0, 1, 2],
      more: false,
      short: false,
    });
  });

  it("puts what doesn't fit under More from the end, keeping room for More", () => {
    expect(fitBar({ widths: [50, 60, 70, 80], room: 200, more: 40 })).toEqual({
      shown: [0, 1],
      more: true,
      short: false,
    });
  });

  it("keeps the current entry, making room for it before it comes", () => {
    const fit = fitBar({ widths: [50, 60, 70, 80], room: 200, more: 40, active: 3 });
    expect(fit.shown).toEqual([0, 3]);
    expect(fit.more).toBe(true);
    expect(fit.short).toBe(false);
  });

  it("shows More for pages of its own, whatever fits", () => {
    expect(fitBar({ widths: [50, 60], room: 400, more: 40, forced: true })).toEqual({
      shown: [0, 1],
      more: true,
      short: false,
    });
  });

  it("says when even the current entry and More don't fit", () => {
    expect(fitBar({ widths: [50, 160], room: 150, more: 40, active: 1 }).short).toBe(true);
    expect(fitBar({ widths: [], room: 0, more: 40 }).short).toBe(false);
  });
});

function mountShell(attrs = "", children = ""): PiperunAppShell {
  document.body.innerHTML = `<piperun-app-shell label="Main" menu-label="Menu" more-label="More"
    close-label="Close" ${attrs}>${children}</piperun-app-shell>`;
  const el = document.querySelector("piperun-app-shell");
  if (!el) throw new Error("no shell");
  return el;
}

describe("piperun-app-shell", () => {
  it("names its parts from the page's words", () => {
    const el = mountShell('new-label="New" new-menu-label="Create new"');
    const root = shadow(el);
    expect(root.querySelector("nav")?.getAttribute("aria-label")).toBe("Main");
    expect(root.querySelector(".more-button")?.textContent).toBe("More");
    expect(root.querySelector(".new-button")?.textContent).toBe("New Create new");
    expect(root.querySelector(".new .x")?.getAttribute("aria-label")).toBe("Close");
    expect(root.querySelector("piperun-menu-toggle")?.getAttribute("label")).toBe("Menu");
    expect(root.querySelector("piperun-menu-sheet")?.getAttribute("label")).toBe("Menu");
    el.setAttribute("more-label", "Mehr");
    expect(root.querySelector(".more-button")?.textContent).toBe("Mehr");
  });

  it("hides the parts the page leaves empty, and shows them once filled", async () => {
    const el = mountShell("", '<div slot="status">ok</div>');
    const root = shadow(el);
    const hidden = (cls: string) => (root.querySelector(cls) as HTMLElement).hidden;
    expect(hidden(".status")).toBe(false);
    expect(hidden(".switcher")).toBe(true);
    expect(hidden(".account")).toBe(true);
    expect(hidden(".new")).toBe(true);
    expect(hidden(".new-row")).toBe(true);
    expect(root.querySelector(".nav")?.hasAttribute("data-empty")).toBe(true);
    el.insertAdjacentHTML(
      "beforeend",
      `<div slot="account">mara</div><a slot="new" href="/new">New repository</a>
       <a slot="menu-new" href="/new">Repository</a><a slot="nav" href="/">Home</a>`,
    );
    await microtask();
    expect(hidden(".account")).toBe(false);
    expect(hidden(".new")).toBe(false);
    expect(hidden(".new-row")).toBe(false);
    expect(root.querySelector(".nav")?.hasAttribute("data-empty")).toBe(false);
  });

  it("opens its menu as the sheet does, and says so", async () => {
    // happy-dom's window is 1024 pixels wide: a breakpoint past it folds the bar.
    const el = mountShell('breakpoint="4000"', '<a slot="menu" href="#a">A</a>');
    const sheet = shadow(el).querySelector("piperun-menu-sheet") as HTMLElement & {
      open: boolean;
    };
    const states: string[] = [];
    el.addEventListener("toggle", (e) => states.push((e as ToggleEvent).newState));
    el.show();
    expect(sheet.open).toBe(true);
    expect(el.open).toBe(true);
    (shadow(el).querySelector("piperun-menu-toggle") as HTMLElement).click();
    expect(sheet.open).toBe(false);
    expect(el.hasAttribute("open")).toBe(false);
    el.open = true;
    expect(sheet.open).toBe(true);
    el.close();
    expect(states).toEqual(["open", "closed", "open", "closed"]);
  });

  it("folds under its breakpoint and tells the page once it is in it", async () => {
    document.body.innerHTML = `<div id="box"></div>`;
    const seen: boolean[] = [];
    const el = document.createElement("piperun-app-shell");
    el.setAttribute("breakpoint", "4000");
    el.addEventListener("piperun-collapse", (e) =>
      seen.push((e as CollapseEvent).detail.collapsed),
    );
    document.getElementById("box")?.append(el);
    expect(el.collapsed).toBe(true);
    expect(el.hasAttribute("collapsed")).toBe(true);
    expect(seen).toEqual([]);
    await microtask();
    expect(seen).toEqual([true]);
    expect(shadow(el).querySelector("piperun-menu-toggle")?.getAttribute("breakpoint")).toBe(
      "4000",
    );
    el.setAttribute("breakpoint", "600");
    await microtask();
    expect(el.collapsed).toBe(false);
    expect(seen).toEqual([true, false]);
  });

  it("keeps the menu shut above its breakpoint", () => {
    const el = mountShell('breakpoint="600"', '<a slot="menu" href="#a">A</a>');
    el.show();
    expect(el.open).toBe(false);
  });

  it("keeps --bar-h on the page's root, and 0 when it doesn't stick", () => {
    const el = mountShell();
    expect(document.documentElement.style.getPropertyValue("--bar-h")).toMatch(/px$/);
    el.setAttribute("sticky", "none");
    expect(document.documentElement.style.getPropertyValue("--bar-h")).toBe("0px");
    el.remove();
    expect(document.documentElement.style.getPropertyValue("--bar-h")).toBe("");
  });
});

describe("piperun-nav-tabs", () => {
  it("names its row and keeps --tabs-h while it sticks", () => {
    document.body.innerHTML = `<piperun-nav-tabs label="Repository" sticky>
      <a href="#code" aria-current="page">Code</a><a href="#pulls">Pull requests</a>
    </piperun-nav-tabs>`;
    const el = document.querySelector("piperun-nav-tabs");
    if (!el) throw new Error("no tabs");
    expect(shadow(el).querySelector("nav")?.getAttribute("aria-label")).toBe("Repository");
    expect(el.current?.textContent).toBe("Code");
    expect(document.documentElement.style.getPropertyValue("--tabs-h")).toMatch(/px$/);
    el.removeAttribute("sticky");
    expect(document.documentElement.style.getPropertyValue("--tabs-h")).toBe("");
  });
});

// The app's own link component, marked so the test sees it was used.
const Link: ShellLink = ({ href, ...rest }) => <a {...rest} href={href} data-app-link="" />;

describe("AppShell", () => {
  const props: AppShellProps = {
    labels: { nav: "Main", menu: "Menu", more: "More", close: "Close" },
    brand: <a href="/">piperun</a>,
    Link,
    current: "queue",
    entries: [
      { id: "home", label: "Home", href: "/", icon: "home", where: "menu" },
      { id: "pipelines", label: "Pipelines", href: "/pipelines", icon: "pipeline" },
      {
        id: "queue",
        label: "Queue",
        href: "/queue",
        badge: <b className="count">3</b>,
        note: "3 waiting",
      },
      { id: "grafana", label: "Grafana", href: "/x/grafana", more: true },
    ],
    status: <span>4/4</span>,
    create: {
      label: "New",
      menuLabel: "Create new",
      links: [{ href: "/new", label: "New repository", short: "Repository", icon: "repo" }],
    },
    account: <button type="button">mara</button>,
    menuAccount: <p>mara · admin · Acme</p>,
  };

  async function render(p: AppShellProps) {
    const box = document.createElement("div");
    document.body.append(box);
    const root = createRoot(box);
    await act(async () => root.render(<AppShell {...p} />));
    return { root, shell: box.querySelector("piperun-app-shell") as PiperunAppShell };
  }

  const slotted = (shell: Element, slot: string) =>
    [...shell.querySelectorAll(`:scope > [slot="${slot}"]`)] as HTMLElement[];

  it("renders each entry into the bar and the menu with the app's links", async () => {
    const { shell } = await render(props);
    expect(shell.getAttribute("label")).toBe("Main");
    expect(shell.getAttribute("new-menu-label")).toBe("Create new");
    const nav = slotted(shell, "nav");
    expect(nav.map((a) => a.getAttribute("data-label"))).toEqual(["Pipelines", "Queue"]);
    expect(nav.every((a) => a.hasAttribute("data-app-link"))).toBe(true);
    expect(nav[1]?.getAttribute("aria-current")).toBe("page");
    expect(nav[1]?.getAttribute("data-note")).toBe("3 waiting");
    expect(nav[1]?.querySelector(".count")?.textContent).toBe("3");
    expect(slotted(shell, "more").map((a) => a.textContent)).toEqual(["Grafana"]);

    const menu = slotted(shell, "menu");
    expect(menu.map((a) => a.textContent)).toEqual([
      "Home",
      "Pipelines",
      "Queue3 waiting",
      "More",
      "Grafana",
    ]);
    expect(menu[0]?.querySelector("piperun-icon")?.getAttribute("name")).toBe("home");
    expect(menu[3]?.hasAttribute("data-heading")).toBe(true);
    expect(menu[2]?.getAttribute("aria-current")).toBe("page");

    expect(slotted(shell, "new").map((a) => a.textContent)).toEqual(["New repository"]);
    const choice = slotted(shell, "menu-new")[0];
    expect(choice?.textContent).toBe("Repository");
    expect(choice?.getAttribute("aria-label")).toBe("New repository");
    expect(slotted(shell, "status")).toHaveLength(1);
    expect(slotted(shell, "account")).toHaveLength(1);
    expect(slotted(shell, "menu-account")).toHaveLength(1);
    expect(slotted(shell, "switcher")).toHaveLength(0);
  });

  it("draws the entries' icons in the bar only when asked", async () => {
    const icons = (shell: Element) =>
      slotted(shell, "nav").map(
        (a) => a.querySelector("piperun-icon")?.getAttribute("name") ?? null,
      );
    const plain = await render(props);
    expect(icons(plain.shell)).toEqual([null, null]);
    await act(async () => plain.root.unmount());

    const { shell } = await render({
      ...props,
      barIcons: true,
      entries: [
        ...(props.entries ?? []),
        { id: "docs", label: "Docs", href: "/docs", mark: <img alt="" src="/docs.svg" /> },
      ],
    });
    // an entry with no icon keeps no room for one
    expect(icons(shell)).toEqual(["pipeline", null, null]);
    const [pipelines, , docs] = slotted(shell, "nav");
    const icon = pipelines?.firstElementChild;
    expect(icon?.localName).toBe("piperun-icon");
    expect(icon?.getAttribute("size")).toBe("16");
    expect(pipelines?.textContent).toBe("Pipelines");
    expect(pipelines?.getAttribute("data-label")).toBe("Pipelines");
    expect(docs?.firstElementChild?.localName).toBe("img");
    // the phone menu's rows are as they were
    expect(slotted(shell, "menu")[1]?.querySelector("piperun-icon")?.getAttribute("size")).toBe(
      "20",
    );
  });

  it("puts the account first in the menu when asked", async () => {
    const sheet = (shell: Element) => shadow(shell).querySelector("piperun-menu-sheet");
    const plain = await render(props);
    expect(sheet(plain.shell)?.hasAttribute("account-first")).toBe(false);
    await act(async () => plain.root.render(<AppShell {...props} accountFirst />));
    expect(plain.shell.hasAttribute("account-first")).toBe(true);
    expect(sheet(plain.shell)?.hasAttribute("account-first")).toBe(true);
    await act(async () => plain.root.render(<AppShell {...props} />));
    expect(sheet(plain.shell)?.hasAttribute("account-first")).toBe(false);
  });

  it("makes the profile the phone menu's account button, named by the app", async () => {
    const { root, shell } = await render({
      ...props,
      breakpoint: 4000,
      labels: { ...props.labels, account: "Account menu" },
      menuProfile: <b>mara</b>,
    });
    const sheet = shadow(shell).querySelector("piperun-menu-sheet") as Element;
    expect(sheet.getAttribute("account-label")).toBe("Account menu");
    expect(slotted(shell, "menu-profile")[0]?.textContent).toBe("mara");
    const who = shadow(sheet).querySelector<HTMLButtonElement>(".who");
    expect(who?.hidden).toBe(false);
    expect(who?.textContent).toContain("Account menu, ");
    // signed out there is no profile, and the account shows as it is
    await act(async () => root.render(<AppShell {...props} breakpoint={4000} />));
    await new Promise((r) => setTimeout(r));
    expect(slotted(shell, "menu-profile")).toHaveLength(0);
    expect(who?.hidden).toBe(true);
    expect(sheet.hasAttribute("account-label")).toBe(false);
  });

  it("closes the menu when the address changes", async () => {
    const { root, shell } = await render({ ...props, breakpoint: 4000, here: "/queue" });
    await act(async () => shell.show());
    expect(shell.open).toBe(true);
    await act(async () => root.render(<AppShell {...props} breakpoint={4000} here="/nodes" />));
    expect(shell.open).toBe(false);
  });

  it("tells the app when the bar folds and the menu opens", async () => {
    const folds: boolean[] = [];
    const opens: boolean[] = [];
    const { shell } = await render({
      ...props,
      breakpoint: 4000,
      onCollapse: (c) => folds.push(c),
      onToggle: (o) => opens.push(o),
    });
    await act(async () => microtask());
    expect(folds).toEqual([true]);
    await act(async () => shell.show());
    await act(async () => shell.close());
    expect(opens).toEqual([true, false]);
  });
});
