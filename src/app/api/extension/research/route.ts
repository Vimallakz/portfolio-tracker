import { revalidatePath } from "next/cache";
import type { NextRequest } from "next/server";
import { z } from "zod";

import type { ExtensionResearchResponse, ExtensionSaveResearchResponse } from "@/lib/extension/contract";
import { errorJson, json, withTokenUser } from "@/lib/extension/http";
import { getExtensionResearch, saveExtensionResearch } from "@/lib/extension/research";
import { isValidTicker, normalizeTicker } from "@/lib/portfolio/securities/ticker";
import { findOwnedProfile } from "@/lib/profiles/queries";
import { researchInputSchema } from "@/lib/research/schema";

const slugSchema = z.string().max(20).refine(isValidTicker, "Not a US ticker.").transform(normalizeTicker);

const saveSchema = z.object({
  profileId: z.string().min(1).max(64),
  slug: slugSchema,
  name: z.string().trim().min(1).max(200),
  values: researchInputSchema,
  updatedAt: z.iso.datetime().nullable(),
});

const noProfile = () => errorJson("Choose one of your profiles in the extension.", 404);

/** One security's full research, for the card and its form. */
export async function GET(request: NextRequest) {
  return withTokenUser(request, async ({ userId }) => {
    const params = request.nextUrl.searchParams;
    const slug = slugSchema.safeParse(params.get("slug"));
    const profile = await findOwnedProfile(userId, params.get("profileId") ?? "");

    if (!profile) return noProfile();
    if (!slug.success) return errorJson("Not a US ticker.", 400);

    return json<ExtensionResearchResponse>(await getExtensionResearch(profile.id, slug.data));
  });
}

/** Saves the form. A security the app does not know yet is added under its Tickertape name. */
export async function PUT(request: Request) {
  return withTokenUser(request, async ({ userId }) => {
    const parsed = saveSchema.safeParse(await request.json().catch(() => null));

    if (!parsed.success) {
      return errorJson(parsed.error.issues[0]?.message ?? "Check the form and try again.", 400);
    }

    const { profileId, slug, name, values, updatedAt } = parsed.data;
    const profile = await findOwnedProfile(userId, profileId);

    if (!profile) return noProfile();

    const result = await saveExtensionResearch(profile.id, {
      slug,
      name,
      updatedAt: updatedAt ? new Date(updatedAt) : null,
      research: values,
    });

    if (result.status === "conflict") {
      return errorJson("This research was changed somewhere else. Copy your edits, then open it again.", 409);
    }
    if (result.status === "clash") {
      return errorJson(`${slug} or “${name}” belongs to a different security in the app. Check its ticker there.`, 409);
    }

    revalidatePath("/", "layout");
    return json<ExtensionSaveResearchResponse>({ securityId: result.securityId });
  });
}
