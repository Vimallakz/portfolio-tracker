import type { ExtensionSecurity } from "../../src/lib/extension/contract";
import { closeCard, isCardOpenFor, isEditing, isInsideCard, openCard } from "./card";
import { el } from "./dom";
import { chipView } from "./format";
import { DATA_VERSION_KEY, send } from "./messages";
import { LIST_PAGE, ROW, STOCK_LINK, STOCK_PAGE, STOCK_TITLE, slugFromHref, slugFromPath } from "./selectors";
import { CHIP_CSS } from "./styles";

const CHIP_TAG = "pi-target-chip";

type Data = { generatedAt: string; profile: { id: string; name: string }; bySlug: Map<string, ExtensionSecurity> };

let data: Data | null = null;
/** A just-saved security whose card opens again with the fresh data. */
let reopenSlug: string | null = null;

/** The stock's name as the page shows it, without our chip's text. */
function pageName(slug: string): string | null {
  if (slugFromPath(location.pathname) !== slug) {
    return null;
  }

  return document.querySelector(STOCK_TITLE)?.textContent?.trim() || null;
}

function toggleCard(chip: HTMLElement, slug: string) {
  const wasOpen = isCardOpenFor(chip);

  if (!closeCard() || wasOpen || !data) {
    return;
  }

  openCard(chip, { slug, security: data.bySlug.get(slug), profile: data.profile, pageName: pageName(slug) }, () => {
    // The save drops the cached data; show the new numbers once they arrive.
    reopenSlug = slug;
  });
}

function createChip(slug: string): HTMLElement {
  const host = document.createElement(CHIP_TAG);
  host.dataset.slug = slug;

  const root = host.attachShadow({ mode: "open" });
  const view = chipView(data?.bySlug.get(slug));
  const button = el("button", view.tone);
  button.type = "button";
  button.title = "Portfolio Intelligence";

  if (view.stopHit) {
    button.append(el("span", "stop"));
  }

  button.append(view.text);

  if (view.buy) {
    button.append(el("span", `buy ${view.buy.tone}`, view.buy.text));
  }

  root.append(el("style", undefined, CHIP_CSS), button);

  // The chip often sits inside a row link; keep Tickertape from navigating or opening the row.
  for (const type of ["pointerdown", "mousedown", "mouseup", "touchstart"]) {
    host.addEventListener(type, (event) => event.stopPropagation());
  }

  host.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    toggleCard(host, slug);
  });

  return host;
}

function bottomOf(node: Node): number | null {
  if (node instanceof Element) {
    return node.getBoundingClientRect().bottom;
  }

  const range = document.createRange();
  range.selectNodeContents(node);
  const rect = range.getBoundingClientRect();
  return rect.height > 0 ? rect.bottom : null;
}

/** A chip that wrapped below its link's content (e.g. under a button) gets room above it instead of beside it. */
function markStacked(chip: HTMLElement) {
  const previous = chip.previousSibling;
  const previousBottom = previous ? bottomOf(previous) : null;

  chip.toggleAttribute("data-stacked", previousBottom !== null && chip.getBoundingClientRect().top >= previousBottom - 1);
}

function decorateList() {
  for (const link of document.querySelectorAll<HTMLAnchorElement>(STOCK_LINK)) {
    const slug = slugFromHref(link.getAttribute("href") ?? "");

    if (!slug || link.querySelector(CHIP_TAG) || !link.textContent?.trim()) {
      continue;
    }

    const row = link.closest(ROW);

    if (row?.querySelector(`${CHIP_TAG}[data-slug="${CSS.escape(slug)}"]`)) {
      continue;
    }

    const chip = createChip(slug);
    link.append(chip);
    markStacked(chip);
  }
}

function decorateStockPage(slug: string) {
  for (const title of document.querySelectorAll<HTMLElement>(STOCK_TITLE)) {
    if (!title.querySelector(CHIP_TAG)) {
      title.append(createChip(slug));
    }
  }
}

let lastPath = location.pathname;

function decorate() {
  if (location.pathname !== lastPath) {
    lastPath = location.pathname;
    clearChips();
  }

  if (!data) {
    return;
  }

  if (LIST_PAGE.test(location.pathname)) {
    decorateList();
    return;
  }

  const slug = STOCK_PAGE.test(location.pathname) ? slugFromPath(location.pathname) : null;

  if (slug) {
    decorateStockPage(slug);
  }
}

function clearChips() {
  // An open form keeps what was typed; it saves under its own security.
  if (!isEditing()) {
    closeCard();
  }

  document.querySelectorAll(CHIP_TAG).forEach((chip) => chip.remove());
}

async function load() {
  let result;

  try {
    result = await send({ type: "getSecurities" });
  } catch {
    // The extension was reloaded or removed; this page's script is orphaned.
    observer.disconnect();
    return;
  }

  if (result.status === "ok" && result.data.generatedAt === data?.generatedAt) {
    return;
  }

  clearChips();

  if (result.status !== "ok") {
    data = null;
    return;
  }

  data = {
    generatedAt: result.data.generatedAt,
    profile: result.data.profile,
    bySlug: new Map(result.data.securities.map((security) => [security.slug, security])),
  };
  decorate();

  if (reopenSlug) {
    const slug = reopenSlug;
    reopenSlug = null;
    // Tickertape renders some names twice, one of them hidden.
    const chip = [...document.querySelectorAll<HTMLElement>(`${CHIP_TAG}[data-slug="${CSS.escape(slug)}"]`)].find(
      (candidate) => candidate.getClientRects().length > 0,
    );

    if (chip && !isEditing()) {
      toggleCard(chip, slug);
    }
  }
}

let scheduled = 0;

const observer = new MutationObserver(() => {
  if (!scheduled) {
    scheduled = window.setTimeout(() => {
      scheduled = 0;
      decorate();
    }, 150);
  }
});

observer.observe(document.documentElement, { childList: true, subtree: true });

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    closeCard({ focusChip: true });
  }
});

document.addEventListener(
  "pointerdown",
  (event) => {
    if (!isEditing() && !isInsideCard(event.composedPath())) {
      closeCard();
    }
  },
  true,
);

/** The card is pinned to its chip, so it closes when the chip moves, unless something is being typed. */
function onPageMoved(event: Event) {
  if (!isEditing() && !isInsideCard(event.composedPath())) {
    closeCard();
  }
}

window.addEventListener("resize", onPageMoved);
window.addEventListener("scroll", onPageMoved, { capture: true, passive: true });

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && DATA_VERSION_KEY in changes) {
    void load();
  }
});

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") {
    void load();
  }
});

void load();
