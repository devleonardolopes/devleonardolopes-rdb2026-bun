import type { TransactionPayload } from './types';

const MCC_RISK: Record<string, number> = {
  '5411': 0.15,
  '5812': 0.30,
  '5912': 0.20,
  '5944': 0.45,
  '7801': 0.80,
  '7802': 0.75,
  '7995': 0.85,
  '4511': 0.35,
  '5311': 0.25,
  '5999': 0.50,
};

const MAX_AMOUNT = 10000;
const MAX_INSTALLMENTS = 12;
const AMOUNT_VS_AVG_RATIO = 10;
const MAX_MINUTES = 1440;
const MAX_KM = 1000;
const MAX_TX_COUNT_24H = 20;
const MAX_MERCHANT_AVG_AMOUNT = 10000;
const SCALE = 10000;

function clamp(x: number): number {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

export function vectorize(p: TransactionPayload): Int16Array {
  const v = new Int16Array(14);
  const { transaction, customer, merchant, terminal, last_transaction } = p;

  v[0] = Math.round(clamp(transaction.amount / MAX_AMOUNT) * SCALE);
  v[1] = Math.round(clamp(transaction.installments / MAX_INSTALLMENTS) * SCALE);

  const ratio = customer.avg_amount > 0
    ? (transaction.amount / customer.avg_amount) / AMOUNT_VS_AVG_RATIO
    : 1;
  v[2] = Math.round(clamp(ratio) * SCALE);

  const dt = new Date(transaction.requested_at);
  v[3] = Math.round((dt.getUTCHours() / 23) * SCALE);
  v[4] = Math.round(((dt.getUTCDay() + 6) % 7) / 6 * SCALE);

  if (last_transaction === null) {
    v[5] = -SCALE;
    v[6] = -SCALE;
  } else {
    const lastDt = new Date(last_transaction.timestamp);
    const diffMinutes = (dt.getTime() - lastDt.getTime()) / 60000;
    v[5] = Math.round(clamp(diffMinutes / MAX_MINUTES) * SCALE);
    v[6] = Math.round(clamp(last_transaction.km_from_current / MAX_KM) * SCALE);
  }

  v[7] = Math.round(clamp(terminal.km_from_home / MAX_KM) * SCALE);
  v[8] = Math.round(clamp(customer.tx_count_24h / MAX_TX_COUNT_24H) * SCALE);
  v[9] = terminal.is_online ? SCALE : 0;
  v[10] = terminal.card_present ? SCALE : 0;
  v[11] = customer.known_merchants.includes(merchant.id) ? 0 : SCALE;
  v[12] = Math.round((MCC_RISK[merchant.mcc] ?? 0.5) * SCALE);
  v[13] = Math.round(clamp(merchant.avg_amount / MAX_MERCHANT_AVG_AMOUNT) * SCALE);

  return v;
}
