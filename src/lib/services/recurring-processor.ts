import { revalidateTag } from 'next/cache';
import { adjustAssetBalance } from './asset-balance';
import { getUserKey } from '@/lib/key-cache';
import { prisma } from '@/lib/prisma';
import { getWorkday, isRecurringDue, isWorkdayFrequency, localCalendarDate, moveToWorkday } from '@/lib/recurring-workdays';

type ProcessRecurringResult = {
  ruleId: string;
  name: string;
  success: boolean;
  error?: string;
  nextDueDate?: Date;
  skipped?: boolean;
  toAccountId?: string | null;
};

function computeNextDueDate(current: Date, frequency: string, interval: number): Date {
  const next = new Date(current);
  switch (frequency) {
    case 'daily':
      next.setDate(next.getDate() + interval);
      break;
    case 'weekly':
      next.setDate(next.getDate() + 7 * interval);
      break;
    case 'monthly':
      next.setMonth(next.getMonth() + interval);
      break;
    case 'yearly':
      next.setFullYear(next.getFullYear() + interval);
      break;
  }
  return next;
}

function computeNextFutureDueDate(current: Date, frequency: string, interval: number, reference: Date): Date {
  let next = computeNextDueDate(current, frequency, interval);
  let guard = 0;

  while (next <= reference && guard < 500) {
    next = computeNextDueDate(next, frequency, interval);
    guard += 1;
  }

  if (guard >= 500) {
    throw new Error('周期规则落后太多，请手动调整下次到期日');
  }

  return next;
}

async function getRecurringUserKey(
  userId: string,
  knownKeys: Map<string, string>,
) {
  const existing = knownKeys.get(userId);
  if (existing) return existing;

  const key = await getUserKey(userId);
  if (key) knownKeys.set(userId, key);
  return key;
}

type ProcessDueRecurringOptions = {
  userId?: string;
  derivedKey?: string | null;
  reconciliationOnly?: boolean;
};

async function processDueRecurring(options: ProcessDueRecurringOptions = {}) {
  const now = new Date();
  const today = localCalendarDate(now);
  const knownKeys = new Map<string, string>();
  if (options.userId && options.derivedKey) {
    knownKeys.set(options.userId, options.derivedKey);
  }

  const candidates = await prisma.recurringRule.findMany({
    where: {
      isActive: true,
      nextDueDate: { lte: today > now ? today : now },
      ...(options.reconciliationOnly ? { reconcileThrough: { not: null } } : {}),
      ...(options.userId ? { userId: options.userId } : {}),
    },
  });
  const dueRules = candidates.filter((rule) => isRecurringDue(rule.nextDueDate, rule.frequency, now, today));

  const results: ProcessRecurringResult[] = [];

  for (const candidate of dueRules) {
    try {
      const needsAccountKey = Boolean(candidate.fromAccountId || candidate.toAccountId);
      const derivedKey = needsAccountKey
        ? await getRecurringUserKey(candidate.userId, knownKeys)
        : null;
      if (needsAccountKey && !derivedKey) {
        throw new Error('会话密钥已过期，请退出重新登录后再自动记录');
      }

      let transactionCreated = false;
      let nextDue: Date | undefined;

      await prisma.$transaction(async (tx) => {
        const [lockedRule] = await tx.$queryRaw<{ id: string }[]>`
          SELECT id FROM "RecurringRule"
          WHERE id = ${candidate.id}
          FOR UPDATE
        `;
        if (!lockedRule) throw new Error('周期规则不存在');

        const rule = await tx.recurringRule.findUnique({
          where: { id: candidate.id },
        });
        if (!rule) throw new Error('周期规则不存在');

        if (!rule.isActive || (options.reconciliationOnly && !rule.reconcileThrough) || !isRecurringDue(rule.nextDueDate, rule.frequency, now, today)) {
          nextDue = rule.nextDueDate;
          return;
        }

        const ruleNeedsAccountKey = Boolean(rule.fromAccountId || rule.toAccountId);
        if (ruleNeedsAccountKey && !derivedKey) {
          throw new Error('会话密钥已过期，请退出重新登录后再自动记录');
        }

        const occurrenceDates: Date[] = [];
        if (rule.frequency === 'us-trading-days') {
          nextDue = moveToWorkday(rule.nextDueDate, rule.frequency);
          while (nextDue <= today && getWorkday(nextDue, rule.frequency) === true) {
            occurrenceDates.push(nextDue);
            nextDue = moveToWorkday(nextDue, rule.frequency, 1);
          }
        } else {
          occurrenceDates.push(now);
          nextDue = isWorkdayFrequency(rule.frequency)
            ? moveToWorkday(today, rule.frequency, 1)
            : computeNextFutureDueDate(rule.nextDueDate, rule.frequency, rule.interval, now);
        }

        const description = rule.description || `[周期] ${rule.name}`;
        let datesToCreate = occurrenceDates;
        let correction = rule.amount.times(0);
        let correctedCount = 0;
        if (rule.frequency === 'us-trading-days' && occurrenceDates.length) {
          // Legacy recurring entries used random IDs and the actual posting time.
          const end = new Date(occurrenceDates[occurrenceDates.length - 1]);
          end.setUTCDate(end.getUTCDate() + 1);
          const previous = await tx.transaction.findMany({
            where: {
              userId: rule.userId, type: rule.type, currency: rule.currency,
              fromAccountId: rule.fromAccountId, toAccountId: rule.toAccountId, description,
              // New rules have their own date-based IDs, even when their names coincide.
              OR: [{ NOT: { id: { contains: ':' } } }, { id: { startsWith: rule.id + ':' } }],
              occurredAt: { gte: occurrenceDates[0], lt: end },
            },
            select: { id: true, amount: true, occurredAt: true },
          });
          const scheduled = new Set(occurrenceDates.map(date => date.toISOString().slice(0, 10)));
          const posted = new Set<string>();
          for (const entry of previous) {
            const date = entry.occurredAt.toISOString().slice(0, 10);
            if (!scheduled.has(date)) continue;
            if (posted.has(date)) throw new Error(`${date} 存在重复定投流水，请先核对`);
            posted.add(date);
            if (rule.reconcileThrough && date <= rule.reconcileThrough.toISOString().slice(0, 10)
              && !entry.amount.eq(rule.amount)) {
              correction = correction.plus(rule.amount.minus(entry.amount));
              await tx.transaction.update({ where: { id: entry.id }, data: { amount: rule.amount } });
              correctedCount++;
            }
          }
          datesToCreate = occurrenceDates.filter(date => !posted.has(date.toISOString().slice(0, 10)));
        }
        const created = await tx.transaction.createMany({
          data: datesToCreate.map(occurredAt => ({
            ...(rule.frequency === 'us-trading-days'
              ? { id: `${rule.id}:${occurredAt.toISOString().slice(0, 10)}` } : {}),
            type: rule.type,
            amount: rule.amount,
            categoryId: rule.categoryId,
            fromAccountId: rule.fromAccountId,
            toAccountId: rule.toAccountId,
            description,
            occurredAt,
            currency: rule.currency,
            userId: rule.userId,
          })),
          skipDuplicates: true,
        });
        const amount = rule.amount.times(created.count).plus(correction);
        if (!amount.isZero() && rule.fromAccountId && derivedKey) {
          await adjustAssetBalance(tx, rule.fromAccountId, rule.userId, derivedKey, amount.negated(), null,
            '资金账户不存在', '资金账户余额不足');
        }
        if (!amount.isZero() && rule.toAccountId && derivedKey) {
          await adjustAssetBalance(tx, rule.toAccountId, rule.userId, derivedKey, amount, rule.currency,
            '资金账户不存在', '资金账户余额不足');
        }

        await tx.recurringRule.update({
          where: { id: rule.id },
          data: {
            nextDueDate: nextDue,
            ...(rule.reconcileThrough && nextDue > rule.reconcileThrough ? { reconcileThrough: null } : {}),
          },
        });
        transactionCreated = created.count > 0 || correctedCount > 0;
      });

      results.push({
        ruleId: candidate.id,
        name: candidate.name,
        success: true,
        nextDueDate: nextDue,
        skipped: !transactionCreated,
      });
    } catch (error) {
      results.push({
        ruleId: candidate.id,
        name: candidate.name,
        success: false,
        toAccountId: candidate.toAccountId,
        error: error instanceof Error ? error.message : '周期任务处理失败',
      });
    }
  }

  const userIds = [...new Set(dueRules.map((rule) => rule.userId))];
  for (const userId of options.reconciliationOnly ? [] : userIds) {
    revalidateTag(`user-${userId}`, 'default');
  }

  return { success: true, data: results };
}

export async function processAllDueRecurring() {
  return processDueRecurring();
}

export async function processDueRecurringForUser(userId: string, derivedKey: string) {
  return processDueRecurring({ userId, derivedKey });
}

export async function reconcileFundRulesForUser(userId: string, derivedKey: string) {
  const result = await processDueRecurring({ userId, derivedKey, reconciliationOnly: true });
  return new Map(result.data.filter(entry => !entry.success)
    .map(entry => [entry.toAccountId, entry.error]));
}
