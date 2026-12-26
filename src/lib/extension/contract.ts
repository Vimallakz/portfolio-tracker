/**
 * The JSON shapes /api/extension/* returns. The Chrome extension imports this
 * file too, so it must stay type-only with no imports.
 */

export type ExtensionProfile = { id: string; name: string };

export type ExtensionLoginResponse = {
  token: string;
  /** ISO timestamp. */
  expiresAt: string;
  user: { email: string; name: string | null };
  profiles: ExtensionProfile[];
};

export type ExtensionProfilesResponse = { profiles: ExtensionProfile[] };

export type ExtensionSecurity = {
  securityId: string;
  /** Tickertape's slug (tickertapeTicker, else ticker), uppercased; how rows on Tickertape are matched. */
  slug: string;
  ticker: string | null;
  name: string;
  isHeld: boolean;
  status: string | null;
  statusLabel: string | null;
  conviction: string | null;
  convictionLabel: string | null;
  /** Null for researched securities with no live quote and no snapshot price. */
  price: number | null;
  priceSource: "live" | "snapshot" | null;
  /** ISO date of the price. */
  priceDate: string | null;
  averageBuyPrice: number | null;
  myTarget: number | null;
  /** % from price to my target. */
  myUpside: number | null;
  analystTarget: number | null;
  /** % from price to the analyst target. */
  analystUpside: number | null;
  accumulationMin: number | null;
  accumulationMax: number | null;
  inZone: boolean;
  stopPrice: number | null;
  stopHit: boolean;
  /** Whether the profile has saved research on it. The text is loaded per security. */
  hasResearch: boolean;
  signals: { title: string; tone: "positive" | "negative" | "neutral" }[];
  /** The security's page in the app. */
  url: string;
};

export type ExtensionSecuritiesResponse = {
  profile: ExtensionProfile;
  /** ISO timestamp. */
  generatedAt: string;
  securities: ExtensionSecurity[];
};

/** The research form's fields as strings: blank when not set, prices as decimals in USD. */
export type ExtensionResearchValues = {
  thesis: string;
  whyBought: string;
  businessDescription: string;
  bullCase: string;
  baseCase: string;
  bearCase: string;
  targetPrice: string;
  analystTargetManual: string;
  accumulationMin: string;
  accumulationMax: string;
  stopPrice: string;
  expectedHoldingPeriod: string;
  conviction: string;
  investmentStatus: string;
  risks: string;
  personalNotes: string;
};

export type ExtensionResearchResponse = {
  values: ExtensionResearchValues;
  /** ISO timestamp of the last save, or null with no research yet. */
  updatedAt: string | null;
};

export type ExtensionSaveResearchRequest = {
  profileId: string;
  slug: string;
  /** As shown on Tickertape; names a security the app does not know yet. */
  name: string;
  values: ExtensionResearchValues;
  /** The updatedAt the form was loaded with, so a newer save is never overwritten. */
  updatedAt: string | null;
};

export type ExtensionSaveResearchResponse = { securityId: string };

export type ExtensionErrorResponse = { error: string };
