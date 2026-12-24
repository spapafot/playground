import { request } from '../../../api/client';
import type {
  CreateListingInput,
  ExchangeInput,
  ExchangeQuote,
  MarketplaceListing,
  ModifyInput,
  OfferingSearchInput,
  PurchaseInput,
  ReservedInstances,
  ReservedInstancesOffering,
} from './reserved-instances-types';

const BASE_PATH = '/ec2/reserved-instances';

function toQuery(input: OfferingSearchInput): string {
  const search = new URLSearchParams();
  for (const [name, value] of Object.entries(input)) {
    if (value !== undefined) search.set(name, String(value));
  }
  return search.toString();
}

export const reservedInstancesApi = {
  list: async (): Promise<ReservedInstances[]> =>
    (await request<{ reservedInstances: ReservedInstances[] }>(BASE_PATH)).reservedInstances,

  offeredInstanceTypes: async (): Promise<string[]> =>
    (await request<{ instanceTypes: string[] }>(`${BASE_PATH}/offered-instance-types`))
      .instanceTypes,

  findOfferings: async (input: OfferingSearchInput): Promise<ReservedInstancesOffering[]> =>
    (
      await request<{ offerings: ReservedInstancesOffering[] }>(
        `${BASE_PATH}/offerings?${toQuery(input)}`,
      )
    ).offerings,

  purchase: async (input: PurchaseInput): Promise<void> => {
    await request(BASE_PATH, { method: 'POST', body: input });
  },

  renew: async (reservedInstancesId: string): Promise<void> => {
    await request(`${BASE_PATH}/${encodeURIComponent(reservedInstancesId)}/renew`, {
      method: 'POST',
    });
  },

  deleteQueued: (reservedInstancesId: string): Promise<void> =>
    request<void>(`${BASE_PATH}/${encodeURIComponent(reservedInstancesId)}`, { method: 'DELETE' }),

  modify: async (input: ModifyInput): Promise<void> => {
    await request(`${BASE_PATH}/modifications`, { method: 'POST', body: input });
  },

  quoteExchange: async (input: ExchangeInput): Promise<ExchangeQuote> =>
    (
      await request<{ quote: ExchangeQuote }>(`${BASE_PATH}/exchange-quotes`, {
        method: 'POST',
        body: input,
      })
    ).quote,

  exchange: async (input: ExchangeInput): Promise<void> => {
    await request(`${BASE_PATH}/exchanges`, { method: 'POST', body: input });
  },

  listings: async (): Promise<MarketplaceListing[]> =>
    (await request<{ listings: MarketplaceListing[] }>(`${BASE_PATH}/listings`)).listings,

  createListing: async (input: CreateListingInput): Promise<void> => {
    await request(`${BASE_PATH}/listings`, { method: 'POST', body: input });
  },

  cancelListing: (listingId: string): Promise<void> =>
    request<void>(`${BASE_PATH}/listings/${encodeURIComponent(listingId)}`, { method: 'DELETE' }),
};
