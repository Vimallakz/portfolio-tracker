import type { ExtensionSecurity } from "../../src/lib/extension/contract";

export type Tone = "positive" | "negative" | "muted";

export function formatPrice(value: number | null): string {
  if (value === null) {
    return "—";
  }

  const digits = Math.abs(value) < 1 ? 4 : 2;
  return `$${value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: digits })}`;
}

export function formatPercent(value: number): string {
  return `${value > 0 ? "+" : ""}${value.toFixed(1)}%`;
}

/** "$14" or "$14.50": whole dollars stay short, so a range fits in a row. */
const shortPrice = (value: number) => formatPrice(value).replace(/\.00$/, "");

type Zone = Pick<ExtensionSecurity, "accumulationMin" | "accumulationMax">;

/** "$14 – $17", "from $14" or "up to $17"; null when no buy zone is set. */
export function buyRange({ accumulationMin: min, accumulationMax: max }: Zone, format = shortPrice): string | null {
  if (min !== null && max !== null) {
    return min === max ? format(min) : `${format(min)} – ${format(max)}`;
  }

  if (min !== null) {
    return `from ${format(min)}`;
  }

  return max !== null ? `up to ${format(max)}` : null;
}

export type ChipView = {
  text: string;
  tone: Tone;
  stopHit: boolean;
  /** The buy range beside the target, highlighted while the price is inside it. */
  buy: { text: string; tone: Tone } | null;
};

/** The chip next to a row: analyst target upside first, then research status, else a prompt to add some. */
export function chipView(security: ExtensionSecurity | undefined): ChipView {
  if (!security) {
    return { text: "Add research", tone: "muted", stopHit: false, buy: null };
  }

  const { analystUpside, statusLabel, stopHit, hasResearch, inZone } = security;
  const range = buyRange(security);
  const buy: ChipView["buy"] = range ? { text: `Buy ${range}`, tone: inZone ? "positive" : "muted" } : null;

  if (analystUpside !== null) {
    return analystUpside > 0
      ? { text: `Target ${formatPercent(analystUpside)}`, tone: "positive", stopHit, buy }
      : { text: "Target reached", tone: "muted", stopHit, buy };
  }

  return { text: statusLabel ?? (hasResearch ? "Research" : "Add research"), tone: "muted", stopHit, buy };
}

export type CardRow = { label: string; value: string; note?: string; tone?: Tone };

function targetRow(label: string, target: number | null, upside: number | null): CardRow {
  if (target === null) {
    return { label, value: "—" };
  }

  return {
    label,
    value: formatPrice(target),
    note: upside === null ? undefined : formatPercent(upside),
    tone: upside === null ? undefined : upside > 0 ? "positive" : "muted",
  };
}

/** The rows of the click card, in display order. */
export function cardRows(security: ExtensionSecurity): CardRow[] {
  const rows: CardRow[] = [
    {
      label: security.priceSource === "live" ? "Live price" : "Last price",
      value: formatPrice(security.price),
      note: security.priceSource === "live" || !security.priceDate ? undefined : security.priceDate,
    },
    targetRow("My target", security.myTarget, security.myUpside),
    targetRow("Analyst target", security.analystTarget, security.analystUpside),
  ];

  const range = buyRange(security, formatPrice);

  if (range) {
    rows.push({
      label: "Buy range",
      value: range,
      note: security.price === null ? undefined : security.inZone ? "Inside" : "Outside",
      tone: security.inZone ? "positive" : "muted",
    });
  }

  if (security.stopPrice !== null) {
    rows.push({
      label: "Stop",
      value: formatPrice(security.stopPrice),
      note: security.stopHit ? "Hit" : "Not hit",
      tone: security.stopHit ? "negative" : "muted",
    });
  }

  if (security.averageBuyPrice !== null) {
    rows.push({ label: "Average cost", value: formatPrice(security.averageBuyPrice) });
  }

  return rows;
}
