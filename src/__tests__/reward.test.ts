import assert from 'node:assert/strict';
import test from 'node:test';

import { defaultCommission, prepareStoreOrder } from '../reward.js';

test('defaults commission to 10 percent of amount', () => {
  assert.equal(defaultCommission(1000), 100);
  const order = prepareStoreOrder({
    orderId: 'order-1',
    amount: 1000,
    currency: 'INR',
    status: 'paid',
    affiliateCode: 'aff-1',
  });
  assert.deepEqual(order, {
    orderId: 'order-1',
    amount: 1000,
    currency: 'INR',
    status: 'paid',
    affiliateCode: 'aff-1',
    commission: 100,
  });
});

test('accepts an explicit commission', () => {
  const order = prepareStoreOrder({
    orderId: 'order-2',
    amount: 500,
    currency: 'USD',
    status: 'refunded',
    affiliateCode: 'aff-2',
    commission: 40,
  });
  assert.equal(order.commission, 40);
  assert.equal(order.status, 'refunded');
});
