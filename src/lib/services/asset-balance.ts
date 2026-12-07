import type { Prisma } from '@prisma/client';
import Decimal from 'decimal.js';
import { decryptValue, encryptValue } from '@/lib/crypto';

export async function adjustAssetBalance(
  tx: Prisma.TransactionClient,
  assetId: string,
  userId: string,
  derivedKey: string,
  delta: Decimal,
  fundPurchaseCurrency: string | null,
  missingMessage: string,
  insufficientMessage: string,
) {
  const [asset] = await tx.$queryRaw<{ id: string; balance: string; valuation_method: string | null; currency: string }[]>`
    SELECT id, balance, valuation_method, currency FROM "Asset"
    WHERE id = ${assetId} AND user_id = ${userId}
    FOR UPDATE
  `;
  if (!asset) throw new Error(missingMessage);
  if (asset.valuation_method === 'fund_dca') {
    if (!fundPurchaseCurrency) throw new Error('定投基金按申购流水估值，请使用现金账户付款');
    if (asset.currency !== fundPurchaseCurrency) throw new Error('申购币种与基金账户币种不符');
    return;
  }

  const currentBalance = new Decimal(
    decryptValue(asset.balance, derivedKey, userId),
  );
  const newBalance = currentBalance.plus(delta);
  if (newBalance.isNegative()) {
    throw new Error(insufficientMessage);
  }

  await tx.asset.update({
    where: { id: asset.id },
    data: {
      balance: encryptValue(newBalance.toFixed(4), derivedKey, userId),
      isEncrypted: true,
    },
  });
}
