import type { ExtensionResearchResponse, ExtensionSecurity } from "../../src/lib/extension/contract";
import { el } from "./dom";
import { cardRows } from "./format";
import { send } from "./messages";
import { researchNotes } from "./research-fields";
import { createResearchForm } from "./research-form";
import { NO_SEARCH_CLASS } from "./selectors";
import { CARD_CSS } from "./styles";

const CARD_TAG = "pi-target-card";
const MARGIN = 8;

export type CardSubject = {
  slug: string;
  security: ExtensionSecurity | undefined;
  profile: { id: string; name: string };
  /** Tickertape's name for the stock, when the page shows it. Needed to add one the app does not know. */
  pageName: string | null;
};

type OpenCard = {
  host: HTMLElement;
  card: HTMLElement;
  chip: HTMLElement;
  /** Set while the form is open. */
  isDirty: (() => boolean) | null;
};

let open: OpenCard | null = null;

export const isCardOpenFor = (chip: HTMLElement) => open?.chip === chip;
export const isEditing = () => Boolean(open?.isDirty);
export const isInsideCard = (path: EventTarget[]) => Boolean(open && path.some((n) => n === open!.host || n === open!.chip));

/** Closes the card, asking first when that would lose typed text. */
export function closeCard({ force = false, focusChip = false } = {}): boolean {
  if (!open) {
    return true;
  }

  if (!force && open.isDirty?.() && !window.confirm("Discard your research changes?")) {
    return false;
  }

  const { host, chip } = open;
  open = null;
  host.remove();

  if (focusChip) {
    chip.shadowRoot?.querySelector("button")?.focus();
  }

  return true;
}

/** Typing in the card stays in the card: keys are stopped at the window, before Tickertape's shortcuts see them. */
for (const type of ["keydown", "keyup", "keypress"] as const) {
  window.addEventListener(
    type,
    (event) => {
      if (!open || event.target !== open.host) return;
      event.stopImmediatePropagation();
      if (type === "keydown" && event.key === "Escape") closeCard({ focusChip: true });
    },
    true,
  );
}

function place({ host, card, chip }: OpenCard) {
  const rect = chip.getBoundingClientRect();
  const { width, height } = card.getBoundingClientRect();
  const below = rect.bottom + 6;
  const above = rect.top - 6 - height;
  const lowest = window.innerHeight - height - MARGIN;
  const top = below <= lowest ? below : above >= MARGIN ? above : lowest;
  const left = Math.min(rect.left, window.innerWidth - width - MARGIN);

  host.style.top = `${Math.max(MARGIN, top)}px`;
  host.style.left = `${Math.max(MARGIN, left)}px`;
}

function heading({ slug, security, pageName }: CardSubject) {
  const head = el("div", "head");
  head.append(el("span", "name", security?.name ?? pageName ?? slug), el("span", "ticker", slug));
  return head;
}

function details(security: ExtensionSecurity) {
  const badges = el("div", "badges");
  const labels = [security.statusLabel, security.convictionLabel ? `${security.convictionLabel} conviction` : null];

  for (const label of security.hasResearch ? labels : ["No research yet"]) {
    if (label) badges.append(el("span", "badge", label));
  }

  const list = el("dl");

  for (const row of cardRows(security)) {
    const value = el("dd", undefined, row.value);

    if (row.note) {
      value.append(el("span", `note ${row.tone ?? "muted"}`, row.note));
    }

    list.append(el("dt", undefined, row.label), value);
  }

  const nodes: HTMLElement[] = [badges, list];

  if (security.signals.length > 0) {
    const signals = el("ul");

    for (const signal of security.signals) {
      signals.append(el("li", signal.tone === "neutral" ? undefined : signal.tone, signal.title));
    }

    nodes.push(el("h3", undefined, "Signals"), signals);
  }

  return nodes;
}

function notesSection(research: ExtensionResearchResponse) {
  return researchNotes(research.values).flatMap(({ label, text }) => [el("h3", undefined, label), el("p", "text", text)]);
}

/** Opens the card on the chip. `onSaved` runs after the form is saved. */
export function openCard(chip: HTMLElement, subject: CardSubject, onSaved: () => void) {
  const { slug, security, profile, pageName } = subject;
  const name = security?.name ?? pageName;
  const host = document.createElement(CARD_TAG);
  // Closed, so scripts on the page cannot read research or drive the form.
  const root = host.attachShadow({ mode: "closed" });
  const card = el("div", "card");
  const current: OpenCard = { host, card, chip, isDirty: null };

  host.className = NO_SEARCH_CLASS;
  host.setAttribute("role", "dialog");
  host.setAttribute("aria-label", `${slug} in Portfolio Intelligence`);
  root.append(el("style", undefined, CARD_CSS), card);

  const load = () =>
    send({ type: "getResearch", profileId: profile.id, slug }).catch(() => ({
      status: "error" as const,
      error: "The extension was updated. Reload this page.",
    }));

  let loaded: ReturnType<typeof load> | null = null;

  async function edit(button: HTMLButtonElement, message: HTMLElement) {
    button.disabled = true;
    button.textContent = "Opening…";
    const result = await (loaded ??= load());

    if (open !== current) {
      return;
    }

    if (result.status !== "ok") {
      loaded = null;
      button.disabled = false;
      button.textContent = "Try again";
      message.textContent = result.error;
      message.hidden = false;
      place(current);
      return;
    }

    const { form, isDirty } = createResearchForm({
      research: result.data,
      save: (values) =>
        send({
          type: "saveResearch",
          research: { profileId: profile.id, slug, name: name ?? slug, values, updatedAt: result.data.updatedAt },
        }),
      onSaved: () => {
        if (open === current) closeCard({ force: true });
        onSaved();
      },
      onCancel: () => closeCard({ focusChip: true }),
    });

    current.isDirty = isDirty;
    card.classList.add("editing");
    card.replaceChildren(heading(subject), el("p", "empty", `Research for ${profile.name}, in USD.`), form);
    place(current);
    form.querySelector("input")?.focus();
  }

  card.append(heading(subject));

  if (security) {
    card.append(...details(security));
  } else {
    card.append(el("p", "empty", `No research or holding for ${slug} in ${profile.name}.`));
  }

  if (security?.hasResearch) {
    const notes = el("div");
    notes.append(el("p", "empty", "Loading notes…"));
    card.append(notes);
    loaded = load();
    void loaded.then((result) => {
      if (open !== current || current.isDirty) return;
      notes.replaceChildren(
        ...(result.status === "ok" ? notesSection(result.data) : [el("p", "empty", `Notes did not load. ${result.error}`)]),
      );
      if (result.status !== "ok") loaded = null;
      place(current);
    });
  }

  const message = el("p", "error");
  message.hidden = true;
  const foot = el("div", "foot");

  if (name) {
    const button = el("button", "secondary", security?.hasResearch ? "Edit research" : "Add research");
    button.type = "button";
    button.addEventListener("click", () => void edit(button, message));
    foot.append(button);
  } else {
    foot.append(el("span", undefined, "Open the stock's page to add research."));
  }

  if (security) {
    const link = el("a", undefined, "Open in Portfolio ↗");
    link.href = security.url;
    link.target = "_blank";
    link.rel = "noreferrer";
    foot.append(link);
  }

  card.append(message, foot);
  document.documentElement.append(host);
  open = current;
  place(current);
}
