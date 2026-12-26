import type { ExtensionResearchResponse, ExtensionResearchValues } from "../../src/lib/extension/contract";
import { el } from "./dom";
import type { ActionResponse } from "./messages";
import { PRICE_FIELDS, SELECT_FIELDS, TEXT_FIELDS } from "./research-fields";

type FormOptions = {
  research: ExtensionResearchResponse;
  save: (values: ExtensionResearchValues) => Promise<ActionResponse>;
  onSaved: () => void;
  onCancel: () => void;
};

/** The research form inside the card. The app validates; its message is shown above the buttons. */
export function createResearchForm({ research, save, onSaved, onCancel }: FormOptions) {
  const form = el("form");
  form.noValidate = true;
  const fields = new Map<keyof ExtensionResearchValues, HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>();

  function field<T extends HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(
    key: keyof ExtensionResearchValues,
    label: string,
    control: T,
    wide = false,
  ) {
    const wrapper = el("label", wide ? "field wide" : "field");
    control.name = key;
    control.value = research.values[key];
    wrapper.append(el("span", undefined, label), control);
    fields.set(key, control);
    return wrapper;
  }

  const grid = el("div", "fields");

  for (const [key, label] of PRICE_FIELDS) {
    const input = el("input");
    input.inputMode = "decimal";
    input.placeholder = "0.00";
    input.autocomplete = "off";
    grid.append(field(key, `${label} ($)`, input));
  }

  const holding = el("input");
  holding.placeholder = "3–5 years";
  holding.maxLength = 100;
  grid.append(field("expectedHoldingPeriod", "Holding period", holding));

  for (const [key, label, options] of SELECT_FIELDS) {
    const select = el("select");
    select.append(new Option("Not set", ""), ...options.map(([value, text]) => new Option(text, value)));
    grid.append(field(key, label, select));
  }

  for (const [key, label] of TEXT_FIELDS) {
    const textarea = el("textarea");
    textarea.rows = 2;
    textarea.maxLength = 5000;
    grid.append(field(key, label, textarea, true));
  }

  const error = el("p", "error");
  error.setAttribute("role", "alert");
  error.hidden = true;

  const cancel = el("button", "secondary", "Cancel");
  cancel.type = "button";
  cancel.addEventListener("click", onCancel);
  const submit = el("button", "primary", "Save");
  submit.type = "submit";
  const actions = el("div", "actions");
  actions.append(cancel, submit);
  const bar = el("div", "bar");
  bar.append(error, actions);
  form.append(grid, bar);

  const read = () =>
    Object.fromEntries([...fields].map(([key, control]) => [key, control.value])) as ExtensionResearchValues;
  const initial = JSON.stringify(read());

  form.addEventListener("submit", async (event) => {
    event.preventDefault();

    // Only a real click or key press may save, never a script on the page.
    if (!event.isTrusted || submit.disabled) {
      return;
    }

    submit.disabled = true;
    submit.textContent = "Saving…";
    error.hidden = true;

    const result = await save(read()).catch(
      (): ActionResponse => ({ ok: false, error: "The extension was updated. Copy your edits, then reload this page." }),
    );

    if (result.ok) {
      onSaved();
      return;
    }

    submit.disabled = false;
    submit.textContent = "Save";
    error.textContent = result.error;
    error.hidden = false;
  });

  return { form, isDirty: () => JSON.stringify(read()) !== initial };
}
