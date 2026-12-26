import { beforeEach, describe, expect, it, vi } from "vitest";

import { PRICE_FIELDS, researchNotes, SELECT_FIELDS, TEXT_FIELDS } from "../../../extension/src/research-fields";
import { Prisma } from "@/generated/prisma/client";
import { CONVICTION_LABEL, INVESTMENT_STATUS_LABEL } from "@/lib/research/labels";
import { emptyResearchFormValues, researchInputSchema } from "@/lib/research/schema";

const db = vi.hoisted(() => ({
  security: { findMany: vi.fn(), create: vi.fn(), update: vi.fn() },
  securityAlias: { findUnique: vi.fn() },
  securityResearch: { findUnique: vi.fn(), create: vi.fn(), updateMany: vi.fn() },
  $transaction: vi.fn(),
}));
vi.mock("@/lib/db/prisma", () => ({ prisma: db }));

const { getExtensionResearch, saveExtensionResearch } = await import("@/lib/extension/research");

const NU = { id: "sec_nu", ticker: "NU", tickertapeTicker: null };
const input = (updatedAt: Date | null = null) => ({
  slug: "NU",
  name: "Nu Holdings Ltd",
  updatedAt,
  research: researchInputSchema.parse({ ...emptyResearchFormValues, accumulationMin: "14" }),
});
const uniqueClash = () => new Prisma.PrismaClientKnownRequestError("clash", { code: "P2002", clientVersion: "7" });

beforeEach(() => {
  vi.resetAllMocks();
  db.$transaction.mockImplementation((run: (tx: typeof db) => unknown) => run(db));
  db.security.findMany.mockResolvedValue([NU]);
});

describe("saveExtensionResearch", () => {
  it("creates research for a known security", async () => {
    expect(await saveExtensionResearch("p1", input())).toEqual({ status: "ok", securityId: "sec_nu" });
    expect(db.securityResearch.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ profileId: "p1", securityId: "sec_nu", accumulationMin: "14" }),
    });
    expect(db.security.create).not.toHaveBeenCalled();
  });

  it("updates only the version the form was loaded with", async () => {
    const updatedAt = new Date("2026-12-01T00:00:00.000Z");

    db.securityResearch.updateMany.mockResolvedValue({ count: 1 });
    expect(await saveExtensionResearch("p1", input(updatedAt))).toMatchObject({ status: "ok" });
    expect(db.securityResearch.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { profileId: "p1", securityId: "sec_nu", updatedAt } }),
    );

    db.securityResearch.updateMany.mockResolvedValue({ count: 0 });
    expect(await saveExtensionResearch("p1", input(updatedAt))).toEqual({ status: "conflict" });
  });

  it("does not replace research that appeared after a blank form was opened", async () => {
    db.securityResearch.create.mockRejectedValue(uniqueClash());
    expect(await saveExtensionResearch("p1", input())).toEqual({ status: "conflict" });
  });

  it("adds an unknown security under its Tickertape name, so a later import finds it", async () => {
    db.security.findMany.mockResolvedValue([]);
    db.securityAlias.findUnique.mockResolvedValue(null);
    db.security.create.mockResolvedValue({ id: "sec_new" });

    expect(await saveExtensionResearch("p1", input())).toEqual({ status: "ok", securityId: "sec_new" });
    expect(db.security.create.mock.calls[0][0].data).toEqual({
      name: "Nu Holdings Ltd",
      ticker: "NU",
      type: "STOCK",
      aliases: { create: { sourceName: "Nu Holdings Ltd", normalizedName: "nu holdings ltd" } },
    });
  });

  it("gives its ticker to an imported security without one, but never replaces a ticker", async () => {
    db.security.findMany.mockResolvedValue([]);
    db.securityAlias.findUnique.mockResolvedValue({ security: { id: "sec_old", ticker: null, tickertapeTicker: null } });

    expect(await saveExtensionResearch("p1", input())).toEqual({ status: "ok", securityId: "sec_old" });
    expect(db.security.update).toHaveBeenCalledWith({ where: { id: "sec_old" }, data: { ticker: "NU" } });

    db.securityAlias.findUnique.mockResolvedValue({ security: { id: "sec_old", ticker: "OLD", tickertapeTicker: null } });
    expect(await saveExtensionResearch("p1", input())).toEqual({ status: "clash" });
  });
});

describe("getExtensionResearch", () => {
  it("is blank for an unknown security, and when the ticker is listed under another Tickertape slug", async () => {
    db.security.findMany.mockResolvedValue([{ ...NU, tickertapeTicker: "NU.A" }]);

    expect(await getExtensionResearch("p1", "NU")).toEqual({ values: emptyResearchFormValues, updatedAt: null });
    expect(db.securityResearch.findUnique).not.toHaveBeenCalled();
  });
});

describe("the extension's form fields", () => {
  it("cover the app's form, with the same options", () => {
    const keys = [...PRICE_FIELDS, ...SELECT_FIELDS, ...TEXT_FIELDS].map(([key]) => key as string);

    expect([...keys, "expectedHoldingPeriod"].sort()).toEqual(Object.keys(emptyResearchFormValues).sort());
    expect(SELECT_FIELDS.map(([, , options]) => Object.fromEntries(options))).toEqual([INVESTMENT_STATUS_LABEL, CONVICTION_LABEL]);
  });

  it("read out only what is filled in", () => {
    expect(researchNotes({ ...emptyResearchFormValues, thesis: "Growing fast", risks: "  " })).toEqual([
      { label: "Investment thesis", text: "Growing fast" },
    ]);
  });
});
