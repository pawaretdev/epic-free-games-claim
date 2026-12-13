// @vitest-environment node
import { describe, it, expect, beforeEach } from 'vitest';
import { fakeBrowser } from 'wxt/testing';
import { Platforms } from '@/entrypoints/enums/platforms';
import { getStorageItem, setStorageItem } from '@/entrypoints/hooks/useStorage';
import { FreeGame } from '@/entrypoints/types/freeGame';
import {
  CLAIM_HISTORY_KEY,
  ClaimedGame,
  claimedGame,
  MAX_CLAIM_HISTORY,
  parseConfirmedClaim,
  recordClaim,
  withClaimedGame,
} from './claimHistory';

const NOW = new Date('2026-12-14T10:00:00.000Z');
const listed = (platform: Platforms, title: string, link: string, extra: Partial<FreeGame> = {}): FreeGame =>
  ({ platform, title, link, img: `https://img.test/${encodeURIComponent(title)}.png`, ...extra });
const entry = (title: string): ClaimedGame =>
  ({ platform: Platforms.Epic, title, link: `https://store.epicgames.com/en-US/p/${title}`, img: 'i', claimedAt: NOW.toISOString() });

beforeEach(() => {
  fakeBrowser.reset();
});

describe('claimedGame', () => {
  it.each([
    [Platforms.Epic, 'https://store.epicgames.com/en-US/p/julai-03ca17', 'https://store.epicgames.com/p/julai-03ca17?lang=en-US'],
    [Platforms.Steam, 'https://store.steampowered.com/app/204450/Call_of_Juarez/?snr=1', 'https://store.steampowered.com/app/204450/'],
    [Platforms.IndieGala, 'https://freebies.indiegala.com/leaper', 'https://freebies.indiegala.com/leaper/?x=1'],
    [Platforms.PrimeGaming, 'https://luna.amazon.com/claims/abriss-epic/dp/1', 'https://luna.amazon.de/claims/abriss-epic/dp/1/details'],
  ])('finds the %s game a claim tab is on, however its address is written', (platform, link, url) => {
    const games = [listed(platform, 'Other', link.replace(/julai|204450|leaper|abriss/, '999')), listed(platform, 'Right', link)];

    expect(claimedGame({ platform }, url, games, NOW)).toEqual({
      platform, title: 'Right', link, img: 'https://img.test/Right.png', claimedAt: NOW.toISOString(),
    });
  });

  it("takes GOG's one giveaway", () => {
    const giveaway = listed(Platforms.GOG, 'Dead Age 2', 'https://www.gog.com/en/game/dead_age_2');
    expect(claimedGame({ platform: Platforms.GOG }, 'https://www.gog.com/en/', [giveaway], NOW).title).toBe('Dead Age 2');
  });

  it('finds a Prime Gaming offer claimed on the shared page by its title', () => {
    const home = 'https://gaming.amazon.com/home';
    const games = [listed(Platforms.PrimeGaming, 'A', home), listed(Platforms.PrimeGaming, 'B', home)];
    expect(claimedGame({ platform: Platforms.PrimeGaming, title: 'B' }, 'https://luna.amazon.com/claims/home', games, NOW).img)
      .toBe('https://img.test/B.png');
  });

  // The redeem pages' addresses carry the code.
  it("never keeps a redeem page's address", () => {
    const claim = { platform: Platforms.PrimeGaming, title: 'Some Game', store: 'GOG' };
    const game = claimedGame(claim, 'https://www.gog.com/en/redeem/SECRET123?code=SECRET123', [], NOW);

    expect(JSON.stringify(game)).not.toContain('SECRET123');
    expect(game).toMatchObject({ title: 'Some Game', store: 'GOG', link: 'https://luna.amazon.com/claims/home' });
  });

  it("reads a game that is no longer listed from the tab's address, without its query", () => {
    expect(claimedGame({ platform: Platforms.Epic }, 'https://store.epicgames.com/p/skull-and-bones?token=x', [], NOW))
      .toMatchObject({ title: 'Skull And Bones', link: 'https://store.epicgames.com/p/skull-and-bones', img: '/icon/128.png' });
    expect(claimedGame({ platform: Platforms.GOG }, 'https://www.gog.com/en/', [], NOW).title).toBe('GOG');
  });
});

describe('parseConfirmedClaim', () => {
  it('turns down an unknown store', () => {
    expect(parseConfirmedClaim({ platform: 'Nope' })).toBeNull();
    expect(parseConfirmedClaim(null)).toBeNull();
  });

  it('drops a title or store that is no text', () => {
    expect(parseConfirmedClaim({ platform: Platforms.PrimeGaming, title: 3, store: '' })).toEqual({ platform: Platforms.PrimeGaming });
  });
});

describe('withClaimedGame', () => {
  it('puts the newest first and lists a game once', () => {
    const history = withClaimedGame([entry('a')], entry('b'));
    expect(history.map((game) => game.title)).toEqual(['b', 'a']);
    expect(withClaimedGame(history, entry('a'))).toBe(history);
  });

  it('drops the oldest past the limit', () => {
    const full = Array.from({ length: MAX_CLAIM_HISTORY }, (_, i) => entry(`g${i}`));
    const history = withClaimedGame(full, entry('new'));
    expect(history).toHaveLength(MAX_CLAIM_HISTORY);
    expect(history[0].title).toBe('new');
  });
});

describe('recordClaim', () => {
  it('starts the count from zero when none is stored yet', async () => {
    await recordClaim(entry('a'));
    expect(await getStorageItem('counter')).toBe(1);
  });

  // An early version's first claim stored [1], and later ones [1, 1, ...].
  it('repairs a count already stored as a list', async () => {
    await setStorageItem('counter', [1, 1]);
    await recordClaim(entry('a'));
    expect(await getStorageItem('counter')).toBe(3);
  });

  it('counts and lists every claim when several tabs confirm at once', async () => {
    await setStorageItem('counter', 3);
    await Promise.all(['a', 'b', 'c'].map((title) => recordClaim(entry(title))));

    expect(await getStorageItem('counter')).toBe(6);
    expect((await getStorageItem<ClaimedGame[]>(CLAIM_HISTORY_KEY))?.map((game) => game.title)).toEqual(['c', 'b', 'a']);
  });
});
