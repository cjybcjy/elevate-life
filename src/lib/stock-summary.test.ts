import assert from 'node:assert/strict';
import test from 'node:test';
import { summarizeStockHoldings } from './stock-summary';

test('summarizeStockHoldings computes multi-currency value, cost, pnl, and weights purely from DB assets', () => {
  const summary = summarizeStockHoldings(
    [
      {
        id: 'cn-1',
        name: '贵州茅台',
        stockCode: '600519',
        market: 'cn',
        quantity: 10,
        costUnitPrice: 1500,
        currentValue: '16500',
        priceCurrency: 'CNY',
        unitPrice: 1650,
      },
      {
        id: 'us-1',
        name: 'Apple',
        stockCode: 'AAPL',
        market: 'us',
        quantity: 10,
        costUnitPrice: 180,
        currentValue: '2000',
        priceCurrency: 'USD',
        unitPrice: 200,
      },
    ],
    { usdToCny: 7.2, hkdToCny: 0.92, jpyToCny: 0.048 },
  );

  assert.equal(summary.marketStocks.length, 2);
  assert.equal(summary.totalValueCny, 16500 + 2000 * 7.2);
  assert.equal(summary.totalCostCny, 15000 + 1800 * 7.2);
  assert.equal(summary.totalPnlCny, 1500 + 200 * 7.2);
  assert.equal(summary.idleCashCny, null);
  assert.equal(summary.accountTotalCny, null);
  assert.equal(Math.round(summary.holdings.reduce((sum, h) => sum + h.weight, 0)), 100);
});

test('summarizeStockHoldings treats unquoted stock assets from DB as idle cash and adds them to account total', () => {
  const summary = summarizeStockHoldings(
    [
      {
        id: 'hk-1',
        name: '腾讯控股',
        stockCode: '00700',
        market: 'hk',
        quantity: 100,
        costUnitPrice: 300,
        currentValue: '40000',
        priceCurrency: 'HKD',
        unitPrice: 400,
      },
      {
        id: 'cash-broker',
        name: '港股券商可用现金',
        stockCode: null,
        market: null,
        balance: '10000',
        currency: 'HKD',
      },
    ],
    { usdToCny: 7.2, hkdToCny: 0.9, jpyToCny: 0.048 },
  );

  assert.equal(summary.marketStocks.length, 1);
  assert.equal(summary.totalValueCny, 36000);
  assert.equal(summary.totalCostCny, 27000);
  assert.equal(summary.idleCashCny, 9000);
  assert.equal(summary.accountTotalCny, 45000);
});

test('summarizeStockHoldings ignores zero-balance unquoted stock assets for idleCashCny', () => {
  const summary = summarizeStockHoldings([
    {
      id: 'cn-1',
      name: '沪深300ETF',
      stockCode: '510300',
      market: 'cn',
      quantity: 1000,
      costUnitPrice: 4,
      currentValue: '4200',
      priceCurrency: 'CNY',
    },
    {
      id: 'cash-empty',
      name: '证券可用现金',
      stockCode: '',
      market: '',
      balance: '0',
      currency: 'CNY',
    },
  ]);

  assert.equal(summary.idleCashAssets.length, 1);
  assert.equal(summary.idleCashAssets[0]?.id, 'cash-empty');
  assert.equal(summary.idleCashCny, null);
  assert.equal(summary.accountTotalCny, null);
});
