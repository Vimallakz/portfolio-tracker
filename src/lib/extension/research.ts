import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db/prisma";
import type { ExtensionResearchResponse } from "@/lib/extension/contract";
import { tickertapeSlug } from "@/lib/extension/securities";
import { normalizeSecurityName } from "@/lib/portfolio/securities/security-name";
import { guessSecurityType } from "@/lib/portfolio/securities/security-type";
import { type ResearchInput, toResearchFormValues } from "@/lib/research/schema";

const isUniqueClash = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";

const price = (value: Prisma.Decimal | null) => value?.toFixed() ?? null;

/** The security behind a Tickertape slug, matched the same way the extension's list is. */
async function findBySlug(db: Prisma.TransactionClient, slug: string) {
  const matches = await db.security.findMany({
    where: { country: "US", OR: [{ ticker: slug }, { tickertapeTicker: slug }] },
    select: { id: true, ticker: true, tickertapeTicker: true },
  });

  return matches.find((security) => tickertapeSlug(security) === slug) ?? null;
}

/** The profile's own research for a slug, in form values. Blank when there is none. */
export async function getExtensionResearch(profileId: string, slug: string): Promise<ExtensionResearchResponse> {
  const security = await findBySlug(prisma, slug);
  const research = security
    ? await prisma.securityResearch.findUnique({
        where: { profileId_securityId: { profileId, securityId: security.id } },
        omit: { id: true, profileId: true, securityId: true, createdAt: true },
      })
    : null;

  if (!research) {
    return { values: toResearchFormValues(null), updatedAt: null };
  }

  const { updatedAt, ...fields } = research;

  return {
    values: toResearchFormValues({
      ...fields,
      targetPrice: price(research.targetPrice),
      analystTargetManual: price(research.analystTargetManual),
      accumulationMin: price(research.accumulationMin),
      accumulationMax: price(research.accumulationMax),
      stopPrice: price(research.stopPrice),
    }),
    updatedAt: updatedAt.toISOString(),
  };
}

/**
 * Finds the security for a slug, or adds it. A name already imported without a
 * ticker gets this one; a new security keeps Tickertape's name as an alias, so
 * a later CSV import links to it.
 */
async function resolveSecurityId(db: Prisma.TransactionClient, slug: string, name: string): Promise<string | null> {
  const known = await findBySlug(db, slug);

  if (known) {
    return known.id;
  }

  const normalizedName = normalizeSecurityName(name);
  const alias = await db.securityAlias.findUnique({
    where: { normalizedName },
    select: { security: { select: { id: true, ticker: true, tickertapeTicker: true } } },
  });

  if (alias) {
    if (alias.security.ticker || alias.security.tickertapeTicker) {
      return null;
    }

    await db.security.update({ where: { id: alias.security.id }, data: { ticker: slug } });
    return alias.security.id;
  }

  const created = await db.security.create({
    data: {
      name,
      ticker: slug,
      type: guessSecurityType(name),
      aliases: { create: { sourceName: name, normalizedName } },
    },
    select: { id: true },
  });

  return created.id;
}

export type SaveResearchResult =
  | { status: "ok"; securityId: string }
  /** The research was saved elsewhere after this form was loaded. */
  | { status: "conflict" }
  /** The name or ticker belongs to a different security. */
  | { status: "clash" };

/** Creates or replaces the profile's research, unless it changed since `updatedAt`. */
export async function saveExtensionResearch(
  profileId: string,
  {
    slug,
    name,
    updatedAt,
    research,
  }: { slug: string; name: string; updatedAt: Date | null; research: ResearchInput },
): Promise<SaveResearchResult> {
  let securityId: string | null;

  try {
    securityId = await prisma.$transaction((tx) => resolveSecurityId(tx, slug, name));
  } catch (error) {
    if (isUniqueClash(error)) return { status: "clash" };
    throw error;
  }

  if (!securityId) {
    return { status: "clash" };
  }

  if (updatedAt) {
    const { count } = await prisma.securityResearch.updateMany({
      where: { profileId, securityId, updatedAt },
      data: research,
    });
    return count > 0 ? { status: "ok", securityId } : { status: "conflict" };
  }

  try {
    await prisma.securityResearch.create({ data: { ...research, profileId, securityId } });
  } catch (error) {
    if (isUniqueClash(error)) return { status: "conflict" };
    throw error;
  }

  return { status: "ok", securityId };
}
