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

const SCALE = 10000;

const INV_MAX_AMOUNT              = 1 / 10000;
const INV_MAX_INSTALLMENTS        = 1 / 12;
const INV_AMOUNT_VS_AVG_RATIO     = 1 / 10;
const INV_HOURS_SCALE             = (1 / 23) * SCALE;
const INV_DAYS_SCALE              = (1 / 6) * SCALE;
const INV_MAX_MINUTES             = 1 / 1440;
const INV_MAX_KM                  = 1 / 1000;
const INV_MAX_TX_COUNT_24H        = 1 / 20;
const INV_MAX_MERCHANT_AVG_AMOUNT = 1 / 10000;
const MCC_DEFAULT_SCALED          = 0.5 * SCALE;

function parseISO(s: string): [number, number, number] {
  const y  = (s.charCodeAt(0)  - 48) * 1000
           + (s.charCodeAt(1)  - 48) * 100
           + (s.charCodeAt(2)  - 48) * 10
           + (s.charCodeAt(3)  - 48);
  const mo = (s.charCodeAt(5)  - 48) * 10 + (s.charCodeAt(6)  - 48);
  const d  = (s.charCodeAt(8)  - 48) * 10 + (s.charCodeAt(9)  - 48);
  const hh = (s.charCodeAt(11) - 48) * 10 + (s.charCodeAt(12) - 48);
  const mm = (s.charCodeAt(14) - 48) * 10 + (s.charCodeAt(15) - 48);
  const ss = (s.charCodeAt(17) - 48) * 10 + (s.charCodeAt(18) - 48);

  const epoch = Date.UTC(y, mo - 1, d, hh, mm, ss);
  const sundayBased = (((epoch / 86400000) | 0) + 4) % 7;
  const monBased = (sundayBased + 6) % 7;
  return [epoch, hh, monBased];
}

export function vectorize(p: TransactionPayload): Int16Array {
  const v = new Int16Array(14);
  const { transaction, customer, merchant, terminal, last_transaction } = p;

  let x = transaction.amount * INV_MAX_AMOUNT;
  v[0] = Math.round((x < 0 ? 0 : x > 1 ? 1 : x) * SCALE);

  x = transaction.installments * INV_MAX_INSTALLMENTS;
  v[1] = Math.round((x < 0 ? 0 : x > 1 ? 1 : x) * SCALE);

  x = customer.avg_amount > 0
    ? (transaction.amount / customer.avg_amount) * INV_AMOUNT_VS_AVG_RATIO
    : 1;
  v[2] = Math.round((x < 0 ? 0 : x > 1 ? 1 : x) * SCALE);

  const [epochNow, hourNow, dowNow] = parseISO(transaction.requested_at);
  v[3] = Math.round(hourNow * INV_HOURS_SCALE);
  v[4] = Math.round(dowNow * INV_DAYS_SCALE);

  if (last_transaction === null) {
    v[5] = -SCALE;
    v[6] = -SCALE;
  } else {
    const [epochLast] = parseISO(last_transaction.timestamp);
    const diffMinutes = (epochNow - epochLast) / 60000;
    x = diffMinutes * INV_MAX_MINUTES;
    v[5] = Math.round((x < 0 ? 0 : x > 1 ? 1 : x) * SCALE);
    x = last_transaction.km_from_current * INV_MAX_KM;
    v[6] = Math.round((x < 0 ? 0 : x > 1 ? 1 : x) * SCALE);
  }

  x = terminal.km_from_home * INV_MAX_KM;
  v[7] = Math.round((x < 0 ? 0 : x > 1 ? 1 : x) * SCALE);

  x = customer.tx_count_24h * INV_MAX_TX_COUNT_24H;
  v[8] = Math.round((x < 0 ? 0 : x > 1 ? 1 : x) * SCALE);

  v[9]  = terminal.is_online ? SCALE : 0;
  v[10] = terminal.card_present ? SCALE : 0;
  v[11] = customer.known_merchants.includes(merchant.id) ? 0 : SCALE;

  const mccRisk = MCC_RISK[merchant.mcc];
  v[12] = mccRisk !== undefined ? Math.round(mccRisk * SCALE) : MCC_DEFAULT_SCALED;

  x = merchant.avg_amount * INV_MAX_MERCHANT_AVG_AMOUNT;
  v[13] = Math.round((x < 0 ? 0 : x > 1 ? 1 : x) * SCALE);

  return v;
}