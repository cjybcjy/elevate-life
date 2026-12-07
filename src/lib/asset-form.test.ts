import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildCreateAssetPayload,
  getDefaultCurrencyForMarket,
  getDefaultMarketForSecurityCategory,
  getSecurityMarketOptions,
} from './asset-form';

test('security defaults map fund to cn_fund and link HK/US markets to HKD/USD', () => {
  assert.equal(getDefaultMarketForSecurityCategory('stock'), 'cn');
  assert.equal(getDefaultMarketForSecurityCategory('fund'), 'cn_fund');
  assert.equal(getSecurityMarketOptions('stock').some((item) => item.value === 'cn_fund'), false);
  assert.equal(getSecurityMarketOptions('fund')[0]?.value, 'cn_fund');
  assert.equal(getDefaultCurrencyForMarket('cn'), 'CNY');
  assert.equal(getDefaultCurrencyForMarket('cn_fund'), 'CNY');
  assert.equal(getDefaultCurrencyForMarket('hk'), 'HKD');
  assert.equal(getDefaultCurrencyForMarket('us'), 'USD');
});

test('buildCreateAssetPayload keeps cash/deposit payload minimal without market fields', () => {
  const payload = buildCreateAssetPayload({
    group: 'cash_deposit',
    name: '  招行活期  ',
    category: 'current_deposit',
    currency: 'CNY',
    balance: '25000',
    market: 'us',
    stockCode: 'AAPL',
    quantity: '10',
  });

  assert.deepEqual(payload, {
    name: '招行活期',
    category: 'current_deposit',
    currency: 'CNY',
    balance: '25000',
  });
});

test('buildCreateAssetPayload strips market and code for gold assets', () => {
  const payload = buildCreateAssetPayload({
    group: 'gold',
    name: '招行金条',
    category: 'gold_physical',
    currency: 'CNY',
    quantity: '50',
    costUnitPrice: '560',
    market: 'cn',
    stockCode: 'AU9999',
  });

  assert.deepEqual(payload, {
    name: '招行金条',
    category: 'gold_physical',
    currency: 'CNY',
    quantity: '50',
    costUnitPrice: '560',
  });
});

test('buildCreateAssetPayload calculates straight-line depreciated balance for fixed assets', () => {
  const payload = buildCreateAssetPayload(
    {
      group: 'fixed',
      name: '家用轿车',
      category: 'vehicle',
      currency: 'CNY',
      enableDepreciation: true,
      costPrice: '200000',
      purchaseDate: '2025-01-01',
      scrapDate: '2027-01-01',
      scrapValue: '40000',
    },
    new Date('2026-01-01').getTime(),
  );

  assert.equal(payload.balance, '120000.0000');
  assert.equal(payload.costPrice, '200000');
  assert.equal(payload.scrapValue, '40000');
});

test('buildCreateAssetPayload maps stock_cash subtype to unquoted stock asset with balance and currency', () => {
  const payload = buildCreateAssetPayload({
    group: 'security',
    name: '  美股券商可用现金 ',
    category: 'stock_cash',
    currency: 'USD',
    balance: '3200',
    market: 'us',
    stockCode: 'IGNORED',
    quantity: '10',
  });

  assert.deepEqual(payload, {
    name: '美股券商可用现金',
    category: 'stock',
    currency: 'USD',
    balance: '3200',
  });
});
