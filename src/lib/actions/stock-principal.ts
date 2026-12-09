'use server';

import Decimal from 'decimal.js';
import { revalidateTag } from 'next/cache';
import { auth } from '@/lib/auth';
import { decryptValue, encryptValue } from '@/lib/crypto';
import { getUserKey, setUserKey } from '@/lib/key-cache';
import { prisma } from '@/lib/prisma';

async function requireUserAndKey() {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return { error: 'Unauthorized' as const };

  const cachedKey = await getUserKey(userId);
  const derivedKey = cachedKey || session.user.derivedKey;
  if (!derivedKey) return { error: '会话密钥已过期，请退出重新登录' as const };
  if (!cachedKey) await setUserKey(userId, derivedKey, Date.parse(session.expires));

  return { userId, derivedKey };
}

export async function getStockPrincipal(): Promise<{ success: boolean; data?: number | null; error?: string }> {
  const ctx = await requireUserAndKey();
  if ('error' in ctx) return { success: false, error: ctx.error };

  const user = await prisma.user.findUnique({
    where: { id: ctx.userId },
    select: { stockPrincipal: true },
  });
  if (!user?.stockPrincipal) return { success: true, data: null };

  try {
    const raw = decryptValue(user.stockPrincipal, ctx.derivedKey, ctx.userId);
    const parsed = Number.parseFloat(raw);
    return { success: true, data: Number.isFinite(parsed) && parsed >= 0 ? parsed : null };
  } catch {
    return { success: false, error: '无法解密股票投入本金，请重新登录' };
  }
}

export async function saveStockPrincipal(
  value: string | null,
): Promise<{ success: boolean; data?: number | null; error?: string }> {
  const ctx = await requireUserAndKey();
  if ('error' in ctx) return { success: false, error: ctx.error };

  const trimmed = value?.trim() ?? '';
  if (!trimmed) {
    await prisma.user.update({
      where: { id: ctx.userId },
      data: { stockPrincipal: null },
    });
    revalidateTag(`user-${ctx.userId}`, 'default');
    return { success: true, data: null };
  }

  let amount: Decimal;
  try {
    amount = new Decimal(trimmed);
  } catch {
    return { success: false, error: '请输入有效的本金金额' };
  }
  if (!amount.isFinite() || amount.isNegative()) {
    return { success: false, error: '投入本金不能小于 0' };
  }

  const encrypted = encryptValue(amount.toFixed(4), ctx.derivedKey, ctx.userId);
  await prisma.user.update({
    where: { id: ctx.userId },
    data: { stockPrincipal: encrypted },
  });

  revalidateTag(`user-${ctx.userId}`, 'default');
  return { success: true, data: amount.toNumber() };
}
