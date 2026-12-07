import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildCreateLiabilityPayload,
  decimalRateToPercentInput,
  percentInputToDecimalRate,
} from './liability-form';

test('percentInputToDecimalRate and decimalRateToPercentInput convert cleanly without float drift', () => {
  assert.equal(percentInputToDecimalRate('3.5'), '0.035');
  assert.equal(percentInputToDecimalRate('4.9%'), '0.049');
  assert.equal(percentInputToDecimalRate(''), '0');
  assert.equal(percentInputToDecimalRate('-1'), null);
  assert.equal(percentInputToDecimalRate('120'), null);

  assert.equal(decimalRateToPercentInput(0.049), '4.9');
  assert.equal(decimalRateToPercentInput(0.035), '3.5');
  assert.equal(decimalRateToPercentInput(0), '0');
});

test('buildCreateLiabilityPayload fills hidden term and startDate defaults for revolving credit', () => {
  const result = buildCreateLiabilityPayload(
    {
      mode: 'revolving',
      name: '  招行信用卡 ',
      category: 'credit_card',
      principal: '50000',
      currentBalance: '3200',
      interestRatePercent: '',
    },
    '2026-12-07',
  );

  assert.equal(result.success, true);
  if (result.success) {
    assert.deepEqual(result.data, {
      name: '招行信用卡',
      category: 'credit_card',
      principal: '50000',
      currentBalance: '3200',
      interestRate: '0',
      termMonths: 12,
      startDate: '2026-12-07',
      paymentMethod: 'revolving_credit',
    });
  }
});

test('buildCreateLiabilityPayload converts percent annual rate for installment loans', () => {
  const result = buildCreateLiabilityPayload({
    mode: 'installment',
    name: '公积金房贷',
    category: 'mortgage',
    principal: '800000',
    interestRatePercent: '2.85',
    termMonths: '360',
    startDate: '2025-01-15',
    paymentMethod: 'equal_interest',
  });

  assert.equal(result.success, true);
  if (result.success) {
    assert.deepEqual(result.data, {
      name: '公积金房贷',
      category: 'mortgage',
      principal: '800000',
      currentBalance: undefined,
      interestRate: '0.0285',
      termMonths: 360,
      startDate: '2025-01-15',
      paymentMethod: 'equal_interest',
    });
  }
});
