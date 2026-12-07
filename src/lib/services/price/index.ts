import { fillMissingFundNavs } from '../fund-dca';
import { prisma } from '@/lib/prisma';
import { fetchCnFundPrice } from './sources/cn-fund';
import { fetchGoldPrice } from './sources/gold';
import { fetchCnStockPrice } from './sources/cn-stock';
import { fetchHkStockPrice } from './sources/hk-stock';
import { fetchUsStockPrice } from './sources/us-stock';
import type { AntiCrawlFetchOptions } from './anti-crawl';

export interface PriceResult {
  code: string;
  name: string;
  price: number;
  market: string;
  currency: string;
  source: string;
  navDate?: string;
}

const DEFAULT_STALE_MS = 60 * 60 * 1000;
const ACTIVE_CN_MARKET_STALE_MS = 5 * 60 * 1000;
const PRICE_REFRESH_CONCURRENCY = 4;

interface PriceRefreshOptions {
  interactive?: boolean;
}

function getBeijingWeekdayAndMinute(date: Date) {
  const beijing = new Date(date.getTime() + 8 * 60 * 60 * 1000);
  return {
    weekday: beijing.getUTCDay(),
    minuteOfDay: beijing.getUTCHours() * 60 + beijing.getUTCMinutes(),
  };
}

function isCnMarketActive(now: Date) {
  const { weekday, minuteOfDay } = getBeijingWeekdayAndMinute(now);
  if (weekday === 0 || weekday === 6) return false;

  const morningOpen = 9 * 60 + 25;
  const morningClose = 11 * 60 + 35;
  const afternoonOpen = 12 * 60 + 55;
  const afternoonClose = 15 * 60 + 5;

  return (
    (minuteOfDay >= morningOpen && minuteOfDay <= morningClose) ||
    (minuteOfDay >= afternoonOpen && minuteOfDay <= afternoonClose)
  );
}

export function isStale(updatedAt: Date, market?: string, now = new Date()): boolean {
  const staleMs = market === 'cn' && isCnMarketActive(now)
    ? ACTIVE_CN_MARKET_STALE_MS
    : DEFAULT_STALE_MS;

  return now.getTime() - updatedAt.getTime() > staleMs;
}

export async function fetchSinglePrice(
  code: string,
  market: string,
  options?: AntiCrawlFetchOptions,
): Promise<PriceResult> {
  switch (market) {
    case 'commodity':
      return fetchGoldPrice(options);
    case 'cn':
      return fetchCnStockPrice(code, options);
    case 'cn_fund':
      return fetchCnFundPrice(code, options);
    case 'hk':
      return fetchHkStockPrice(code, options);
    case 'us':
      return fetchUsStockPrice(code, options);
    default:
      throw new Error(`Unknown market: ${market}`);
  }
}

export async function upsertMarketPrice(result: PriceResult): Promise<void> {
  await prisma.marketPrice.upsert({
    where: { code_market: { code: result.code, market: result.market } },
    create: {
      code: result.code,
      market: result.market,
      name: result.name,
      price: result.price,
      currency: result.currency,
      source: result.source,
    },
    update: {
      name: result.name,
      price: result.price,
      currency: result.currency,
      source: result.source,
    },
  });
}

export async function runWithConcurrency<T>(
  items: readonly T[],
  concurrency: number,
  task: (item: T) => Promise<void>,
): Promise<void> {
  const workerCount = Math.min(
    items.length,
    Math.max(1, Math.floor(concurrency)),
  );
  let nextIndex = 0;

  async function worker() {
    while (nextIndex < items.length) {
      const item = items[nextIndex];
      nextIndex += 1;
      await task(item);
    }
  }

  await Promise.all(
    Array.from({ length: workerCount }, () => worker()),
  );
}

export async function refreshPricesForItems(
  items: { code: string; market: string }[],
  options: PriceRefreshOptions = {},
): Promise<{ success: boolean; errors: string[] }> {
  const errors: string[] = [];

  // Deduplicate by code+market
  const seen = new Set<string>();
  const unique = items.filter((item) => {
    const key = `${item.code}|${item.market}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  // Independent quote requests can overlap, but keep concurrency bounded so
  // cron refreshes do not create an unbounded burst against quote providers.
  const fetchOptions: AntiCrawlFetchOptions | undefined = options.interactive
    ? { skipInitialDelay: true, attempts: 1, timeoutMs: 5000 }
    : undefined;

  await runWithConcurrency(unique, PRICE_REFRESH_CONCURRENCY, async (item) => {
    try {
      const result = await fetchSinglePrice(item.code, item.market, fetchOptions);
      if (result.navDate) {
        const navDate = new Date(result.navDate);
        await prisma.fundNav.upsert({
          where: { code_navDate: { code: result.code, navDate } },
          create: { code: result.code, navDate, price: result.price },
          update: { price: result.price },
        });
        await fillMissingFundNavs(result.code, result.navDate, fetchOptions);
      }
      await upsertMarketPrice(result);
    } catch (error: any) {
      errors.push(`${item.market}:${item.code} - ${error.message}`);
    }
  });

  return { success: errors.length === 0, errors };
}

interface AssetWithCodes {
  stockCode?: string | null;
  market?: string | null;
  category: string;
}

export function getAssetPriceItem({ category, stockCode, market }: AssetWithCodes) {
  if (category === 'gold_physical' || category === 'gold_paper') {
    return { code: 'AU9999', market: 'commodity' };
  }

  const code = stockCode?.trim();
  if (!code || (category !== 'stock' && category !== 'fund')) return null;
  if (market === 'cn_fund' && category !== 'fund') return null;

  // Older mainland fund records used A-share or left the market blank.
  if (category === 'fund' && (!market || market === 'cn') && /^\d{6}$/.test(code)) {
    const isExchangeTraded = /^(?:1[5678]|5)/.test(code) && !code.startsWith('519');
    return { code, market: isExchangeTraded ? 'cn' : 'cn_fund' };
  }

  return market ? { code, market } : null;
}

export function extractPriceItems(assets: AssetWithCodes[]) {
  return assets.map(getAssetPriceItem).filter((item) => item !== null);
}

export async function refreshPricesForUser(
  userId: string,
  options: PriceRefreshOptions = {},
) {
  const assets = await prisma.asset.findMany({
    where: { userId },
    select: { category: true, stockCode: true, market: true },
  });
  const items = extractPriceItems(assets);

  if (items.length === 0) {
    return { success: true, message: '无需要刷新的资产' };
  }

  return refreshPricesForItems(items, options);
}
