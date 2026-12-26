import type { ExtensionResearchValues } from "../../src/lib/extension/contract";

type Key = keyof ExtensionResearchValues;

/** Same labels as the app's research form. */
export const PRICE_FIELDS: [Key, string][] = [
  ["targetPrice", "My target"],
  ["analystTargetManual", "Analyst target"],
  ["accumulationMin", "Buy from"],
  ["accumulationMax", "Buy up to"],
  ["stopPrice", "Stop / exit price"],
];

export const SELECT_FIELDS: [Key, string, [value: string, label: string][]][] = [
  [
    "investmentStatus",
    "Status",
    [["WATCH", "Watch"], ["ACCUMULATE", "Accumulate"], ["HOLD", "Hold"], ["REDUCE", "Reduce"], ["EXIT", "Exit"]],
  ],
  ["conviction", "Conviction", [["LOW", "Low"], ["MEDIUM", "Medium"], ["HIGH", "High"], ["VERY_HIGH", "Very high"]]],
];

export const TEXT_FIELDS: [Key, string][] = [
  ["thesis", "Investment thesis"],
  ["whyBought", "Why I bought it"],
  ["bullCase", "Bull case"],
  ["baseCase", "Base case"],
  ["bearCase", "Bear case"],
  ["risks", "Risks"],
  ["personalNotes", "Personal notes"],
  ["businessDescription", "What the company does"],
];

/** What the card reads out below the prices: only the parts that are filled in. */
export function researchNotes(values: ExtensionResearchValues): { label: string; text: string }[] {
  return [["expectedHoldingPeriod", "Expected holding period"] as [Key, string], ...TEXT_FIELDS].flatMap(([key, label]) =>
    values[key].trim() ? [{ label, text: values[key] }] : [],
  );
}
