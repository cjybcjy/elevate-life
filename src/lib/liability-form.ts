import Decimal from 'decimal.js';

export type LiabilityFormMode = 'revolving' | 'installment';

export interface LiabilityCategoryOption {
  value: string;
  label: string;
}

export const REVOLVING_CATEGORIES: readonly LiabilityCategoryOption[] = [
  { value: 'credit_card', label: '💳 信用卡' },
  { value: 'personal_loan', label: '👤 信用 / 消费额度' },
  { value: 'business_loan', label: '🏢 经营贷额度' },
  { value: 'other', label: '📦 其他' },
];

export const INSTALLMENT_CATEGORIES: readonly LiabilityCategoryOption[] = [
  { value: 'mortgage', label: '🏠 房贷' },
  { value: 'car_loan', label: '🚗 车贷' },
  { value: 'personal_loan', label: '👤 个人贷款' },
  { value: 'student_loan', label: '🎓 助学贷款' },
  { value: 'business_loan', label: '🏢 经营贷款' },
  { value: 'other', label: '📦 其他' },
];

export const INSTALLMENT_PAYMENT_METHODS = [
  { value: 'equal_interest', label: '等额本息' },
  { value: 'equal_principal', label: '等额本金' },
  { value: 'bullet', label: '一次性还本付息' },
] as const;

export const DEFAULT_REVOLVING_TERM_MONTHS = 12;

export function percentInputToDecimalRate(percentInput: string): string | null {
  const trimmed = percentInput.trim().replace(/%$/, '').trim();
  if (!trimmed) return '0';
  try {
    const percent = new Decimal(trimmed);
    if (!percent.isFinite() || percent.isNegative() || percent.gt(100)) {
      return null;
    }
    return percent.div(100).toDecimalPlaces(6).toString();
  } catch {
    return null;
  }
}

export function decimalRateToPercentInput(decimalRate: number | string): string {
  try {
    const rate = new Decimal(decimalRate);
    if (!rate.isFinite() || rate.isNegative()) return '0';
    return rate.times(100).toDecimalPlaces(4).toString();
  } catch {
    return '0';
  }
}

export interface CreateLiabilityFormDraft {
  mode: LiabilityFormMode;
  name: string;
  category: string;
  principal: string;
  currentBalance?: string;
  interestRatePercent?: string;
  termMonths?: string;
  startDate?: string;
  paymentMethod?: string;
}

export interface CreateLiabilityPayload {
  name: string;
  category: string;
  principal: string;
  currentBalance?: string;
  interestRate: string;
  termMonths: number;
  startDate: string;
  paymentMethod: string;
}

export function buildCreateLiabilityPayload(
  draft: CreateLiabilityFormDraft,
  today = new Date().toISOString().split('T')[0],
): { success: true; data: CreateLiabilityPayload } | { success: false; error: string } {
  const name = draft.name.trim();
  if (!name) return { success: false, error: '请填写负债名称' };
  if (!draft.category) return { success: false, error: '请选择分类' };
  if (!draft.principal.trim()) {
    return { success: false, error: draft.mode === 'revolving' ? '请填写授信额度' : '请填写贷款本金' };
  }

  const decimalRate = percentInputToDecimalRate(draft.interestRatePercent ?? '');
  if (decimalRate === null) {
    return { success: false, error: '年利率请输入 0 到 100 之间的数字（例如 3.5 表示 3.5%）' };
  }

  if (draft.mode === 'revolving') {
    return {
      success: true,
      data: {
        name,
        category: draft.category,
        principal: draft.principal.trim(),
        currentBalance: draft.currentBalance?.trim() || undefined,
        interestRate: decimalRate,
        termMonths: DEFAULT_REVOLVING_TERM_MONTHS,
        startDate: today,
        paymentMethod: 'revolving_credit',
      },
    };
  }

  const termMonths = Number(draft.termMonths);
  if (!Number.isInteger(termMonths) || termMonths <= 0) {
    return { success: false, error: '期限请填写大于 0 的整数月' };
  }
  const startDate = draft.startDate?.trim() || '';
  if (!startDate) {
    return { success: false, error: '请选择开始日期' };
  }

  return {
    success: true,
    data: {
      name,
      category: draft.category,
      principal: draft.principal.trim(),
      currentBalance: draft.currentBalance?.trim() || undefined,
      interestRate: decimalRate,
      termMonths,
      startDate,
      paymentMethod: draft.paymentMethod || 'equal_interest',
    },
  };
}
