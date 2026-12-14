import type { Store } from './invite-store';
import { recordStoreOrder, type StoreOrderResult } from './platform-brand-api';
import { prepareStoreOrder, type StoreOrderInput } from './reward';

export async function postStoreOrder(
  host: string,
  store: Store,
  input: StoreOrderInput,
  fetchImpl: typeof fetch,
): Promise<{ status: number; order?: StoreOrderResult; error?: string }> {
  let prepared;
  try {
    prepared = prepareStoreOrder(input);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'The order could not be prepared.';
    return { status: 400, error: message };
  }
  const install = await store.getInstall();
  if (!install?.active || !install.accessToken.trim()) {
    return { status: 409, error: 'Connect the Vyral app before sending orders.' };
  }
  try {
    const order = await recordStoreOrder(host, install.accessToken, prepared, fetchImpl);
    return { status: 200, order };
  } catch (error) {
    console.warn('[saas-creator-ambassador-app] store order failed', {
      error: error instanceof Error ? error.message : 'Vyral rejected the store order.',
    });
    return {
      status: 502,
      error: error instanceof Error ? error.message : 'Vyral rejected the store order.',
    };
  }
}

export async function postStoreOrders(
  host: string,
  store: Store,
  orders: StoreOrderInput[],
  fetchImpl: typeof fetch,
): Promise<{ status: number; orders?: StoreOrderResult[]; error?: string }> {
  if (orders.length === 0) {
    return { status: 400, error: 'At least one order is required.' };
  }
  const recorded: StoreOrderResult[] = [];
  for (const order of orders) {
    const result = await postStoreOrder(host, store, order, fetchImpl);
    if (result.error || !result.order) {
      return { status: result.status, orders: recorded, error: result.error };
    }
    recorded.push(result.order);
  }
  return { status: 200, orders: recorded };
}
