import { Platforms } from "@/entrypoints/enums/platforms.ts";
import { FreeGame } from "@/entrypoints/types/freeGame.ts";
import { scrubText } from "@/entrypoints/utils/diagnosticText.ts";
import { epicProductKey } from "@/entrypoints/utils/epicGames.ts";
import { titleFromSlug } from "@/entrypoints/utils/gogGiveaway.ts";
import { readCounter } from "@/entrypoints/utils/helpers.ts";
import { indieGalaFreebieSlug } from "@/entrypoints/utils/indieGalaGiveaway.ts";
import { LUNA_CLAIMS_URL } from "@/entrypoints/utils/primeGamingApi.ts";
import { claimPagePath, isOfferDetailsPage } from "@/entrypoints/utils/primeGamingGiveaway.ts";
import { steamAppId } from "@/entrypoints/utils/steamOwnership.ts";
import { updateStorageItem } from "@/entrypoints/utils/storageQueue.ts";

// Every game the extension claimed, newest first, for the popup's Claimed tab.
// Written only in the background, kept on this computer.
export const CLAIM_HISTORY_KEY = "claimHistory";
// Well under a megabyte of browser.storage.local.
export const MAX_CLAIM_HISTORY = 2000;

const FALLBACK_IMAGE = "/icon/128.png";
export const MAX_TITLE_LENGTH = 120;

export type ClaimedGame = Pick<FreeGame, "platform" | "title" | "link" | "img" | "store"> & { claimedAt: string };

// A "claimConfirmed" message, checked. `title` and `store` come only with a
// Prime Gaming claim, whose page address alone can't name the game.
export type ConfirmedClaim = { platform: Platforms; title?: string; store?: string };

export function parseConfirmedClaim(data: unknown): ConfirmedClaim | null {
  const { platform, title, store } = (data ?? {}) as Record<string, unknown>;
  const known = Object.values(Platforms).find((value) => value === platform);
  if (!known) return null;
  const text = (value: unknown) => (typeof value === "string" ? scrubText(value, MAX_TITLE_LENGTH) : "");
  return { platform: known, ...(text(title) && { title: text(title) }), ...(text(store) && { store: text(store) }) };
}

// The claim tab's address and the listed link name the same game in different
// forms (locale, query, regional Luna site), so each store compares its own id.
function findListedGame(claim: ConfirmedClaim, url: string, listed: readonly FreeGame[]): FreeGame | undefined {
  const byId = (idOf: (link: string) => string | number | null) => {
    const id = idOf(url);
    return id === null ? undefined : listed.find((game) => idOf(game.link) === id);
  };
  switch (claim.platform) {
    case Platforms.Epic:
      return byId(epicProductKey);
    case Platforms.Steam:
      return byId(steamAppId);
    case Platforms.IndieGala:
      return byId(indieGalaFreebieSlug);
    case Platforms.GOG:
      // One giveaway at a time.
      return listed[0];
    case Platforms.PrimeGaming:
      // Offers claimed on the shared claims page, and codes redeemed on
      // another store's site, have only their title.
      return byId(primeOfferPath) ?? listed.find((game) => game.title === claim.title);
  }
}

function primeOfferPath(link: string): string | null {
  try {
    const path = claimPagePath(link);
    return isOfferDetailsPage(path) ? path : null;
  } catch {
    return null;
  }
}

// A claim whose game isn't listed, e.g. a run cleared the list meanwhile. The
// address goes without its query, and a Prime Gaming claim's not at all: a
// redeem page's can hold the code.
function unlistedGame(claim: ConfirmedClaim, url: string): Pick<ClaimedGame, "title" | "link"> {
  if (claim.platform === Platforms.PrimeGaming) return { title: claim.title ?? claim.platform, link: LUNA_CLAIMS_URL };
  const link = url.split(/[?#]/)[0];
  const slug = link.replace(/^\w+:\/\/[^/]+/, "").split("/").filter(Boolean).at(-1) ?? "";
  // Two letters are a language ("/en/"), not a game.
  return { title: claim.title || (slug.length > 2 && titleFromSlug(slug)) || claim.platform, link };
}

export function claimedGame(claim: ConfirmedClaim, url: string, listed: readonly FreeGame[], now: Date = new Date()): ClaimedGame {
  const game = findListedGame(claim, url, listed);
  const { title, link } = game ?? unlistedGame(claim, url);
  const store = game?.store ?? claim.store;
  return {
    platform: claim.platform,
    title,
    link,
    img: game?.img || FALLBACK_IMAGE,
    ...(store ? { store } : {}),
    claimedAt: now.toISOString(),
  };
}

// Prime Gaming's in-page offers share one link, so the title counts too.
export function claimedGameKey(game: ClaimedGame): string {
  return `${game.platform}|${game.link}|${game.title}`;
}

export function withClaimedGame(history: ClaimedGame[], game: ClaimedGame): ClaimedGame[] {
  if (history.some((entry) => claimedGameKey(entry) === claimedGameKey(game))) return history;
  return [game, ...history].slice(0, MAX_CLAIM_HISTORY);
}

// In the background only (see storageQueue.ts): counts the claim and lists it.
// Never throws: the claim itself went through.
export async function recordClaim(game: ClaimedGame): Promise<void> {
  const results = await Promise.allSettled([
    updateStorageItem<unknown>("counter", (stored) => readCounter(stored) + 1),
    updateStorageItem<ClaimedGame[]>(CLAIM_HISTORY_KEY, (history) => withClaimedGame(history ?? [], game)),
  ]);
  for (const result of results) {
    if (result.status === "rejected") console.error("[claimHistory] couldn't record a claim:", result.reason);
  }
}
