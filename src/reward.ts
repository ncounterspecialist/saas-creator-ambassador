/** Matches the public invite page flat commission. */
export const COMMISSION_RATE = 0.1;

export type OrderStatus = 'paid' | 'refunded' | 'cancelled';

export type StoreOrderCurrency = 'INR' | 'USD' | 'EUR' | 'GBP' | 'AED';

const CURRENCIES = new Set<string>(['INR', 'USD', 'EUR', 'GBP', 'AED']);

export type StoreOrderInput = {
  orderId: string;
  amount: number;
  currency: string;
  status: OrderStatus;
  affiliateCode: string;
  /** When omitted, defaults to COMMISSION_RATE of amount. */
  commission?: number;
};

export type PreparedStoreOrder = {
  orderId: string;
  amount: number;
  currency: StoreOrderCurrency;
  status: OrderStatus;
  affiliateCode: string;
  commission: number;
};

function minor(amount: number): number {
  return Math.round(amount * 100);
}

function major(amount: number): number {
  return amount / 100;
}

export function defaultCommission(amount: number): number {
  return major(Math.round(minor(amount) * COMMISSION_RATE));
}

export function prepareStoreOrder(input: StoreOrderInput): PreparedStoreOrder {
  const orderId = input.orderId.trim();
  const affiliateCode = input.affiliateCode.trim();
  const currency = input.currency.trim().toUpperCase();
  if (!orderId || !affiliateCode) {
    throw new Error('An order id and an affiliate code are required.');
  }
  if (!(input.amount > 0)) {
    throw new Error('An order amount must be greater than zero.');
  }
  if (!CURRENCIES.has(currency)) {
    throw new Error('The order currency is not supported.');
  }
  if (input.status !== 'paid' && input.status !== 'refunded' && input.status !== 'cancelled') {
    throw new Error('The order status is invalid.');
  }
  const commission = input.commission === undefined
    ? defaultCommission(input.amount)
    : input.commission;
  if (!(commission >= 0) || commission > input.amount) {
    throw new Error('The commission must be within the order amount.');
  }
  return {
    orderId,
    amount: input.amount,
    currency: currency as StoreOrderCurrency,
    status: input.status,
    affiliateCode,
    commission,
  };
}
