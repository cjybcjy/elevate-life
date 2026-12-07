import type { SerenityStockHolding } from './serenity-stock-ai';

export interface StockSummaryAsset {
  id: string;
  name: string;
  stockCode?: string | null;
  market?: string | null;
  quantity?: number | null;
  costPrice?: string | null;
  costUnitPrice?: number | null;
  currentValue?: string | null;
  balance?: string;
  unitPrice?: number | null;
  priceCurrency?: string | null;
  currency?: string | null;
}

export interface StockForexRates {
  usdToCny: number;
  hkdToCny: number;
  jpyToCny?: number;
}

export const DEFAULT_STOCK_CURRENCY = 'CNY';
export const FALLBACK_STOCK_FOREX_RATES = {
  usdToCny: 7.25,
  hkdToCny: 0.92,
  jpyToCny: 0.048,
};

export interface StockHoldingsSummary {
  marketStocks: StockSummaryAsset[];
  idleCashAssets: StockSummaryAsset[];
  holdings: SerenityStockHolding[];
  totalValueCny: number;
  totalCostCny: number;
  totalPnlCny: number;
  totalPnlRate: number;
  idleCashCny: number | null;
  accountTotalCny: number | null;
  toCny: (val: number, cur?: string | null) => number;
}

export function isQuotedStockAsset(asset: Pick<StockSummaryAsset, 'stockCode' | 'market'>): boolean {
  return Boolean(asset.stockCode?.trim() && asset.market?.trim());
}

export function getStockUnitCost(asset: Pick<StockSummaryAsset, 'costUnitPrice' | 'costPrice'>): number {
  const unitCost = asset.costUnitPrice ?? Number.parseFloat(asset.costPrice || '0');
  return Number.isFinite(unitCost) && unitCost > 0 ? unitCost : 0;
}

export function summarizeStockHoldings(
  stocks: StockSummaryAsset[],
  forexRates?: StockForexRates,
): StockHoldingsSummary {
  const rates = forexRates || FALLBACK_STOCK_FOREX_RATES;
  const cnyRate: Record<string, number> = {
    CNY: 1,
    HKD: rates.hkdToCny,
    USD: rates.usdToCny,
    JPY: rates.jpyToCny ?? FALLBACK_STOCK_FOREX_RATES.jpyToCny,
  };

  function toCny(val: number, cur?: string | null): number {
    return val * (cnyRate[cur || DEFAULT_STOCK_CURRENCY] || 1);
  }

  const marketStocks = stocks.filter(isQuotedStockAsset);
  const unquotedStockAssets = stocks.filter((asset) => !isQuotedStockAsset(asset));

  const totalValueCny = marketStocks.reduce((sum, stock) => {
    const value = Number.parseFloat(stock.currentValue || stock.balance || '0') || 0;
    return sum + toCny(value, stock.priceCurrency || stock.currency);
  }, 0);

  const totalCostCny = marketStocks.reduce((sum, stock) => {
    const qty = stock.quantity || 0;
    const unitCost = getStockUnitCost(stock);
    return sum + toCny(unitCost * qty, stock.priceCurrency || stock.currency);
  }, 0);

  const totalPnlCny = totalValueCny - totalCostCny;
  const totalPnlRate = totalCostCny > 0 ? (totalPnlCny / totalCostCny) * 100 : 0;

  const idleCashSum = unquotedStockAssets.reduce((sum, asset) => {
    const balance = Number.parseFloat(asset.currentValue || asset.balance || '0') || 0;
    return sum + toCny(balance, asset.priceCurrency || asset.currency);
  }, 0);
  const idleCashCny = unquotedStockAssets.length > 0 && idleCashSum > 0 ? idleCashSum : null;
  const accountTotalCny = idleCashCny !== null ? totalValueCny + idleCashCny : null;

  const holdings: SerenityStockHolding[] = marketStocks.map((stock) => {
    const value = Number.parseFloat(stock.currentValue || stock.balance || '0') || 0;
    const qty = stock.quantity || 0;
    const currency = stock.priceCurrency || stock.currency || DEFAULT_STOCK_CURRENCY;
    const unitCost = getStockUnitCost(stock);
    const cost = unitCost * qty;
    const pnl = value - cost;
    const pnlRate = cost > 0 ? (pnl / cost) * 100 : null;
    const marketValueCny = toCny(value, currency);

    return {
      name: stock.name,
      stockCode: stock.stockCode || '',
      market: stock.market || 'cn',
      quantity: qty,
      unitPrice: stock.unitPrice ?? null,
      priceCurrency: currency,
      marketValue: value,
      marketValueCny,
      costValue: cost,
      costValueCny: toCny(cost, currency),
      pnl,
      pnlCny: toCny(pnl, currency),
      pnlRate,
      weight: totalValueCny > 0 ? (marketValueCny / totalValueCny) * 100 : 0,
    };
  });

  return {
    marketStocks,
    idleCashAssets: unquotedStockAssets,
    holdings,
    totalValueCny,
    totalCostCny,
    totalPnlCny,
    totalPnlRate,
    idleCashCny,
    accountTotalCny,
    toCny,
  };
}
