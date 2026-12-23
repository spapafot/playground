import { request } from '../../../api/client';
import type { Ec2Tag } from '../shared/ec2-shared-types';
import type {
  CancellationQuote,
  CapacityBlockOffering,
  CapacityBlockSearch,
  CapacityReservationDetail,
  CapacityReservationSummary,
  CreateCapacityReservationInput,
  ModifyCapacityReservationInput,
  PurchaseCapacityBlockInput,
} from './capacity-reservation-types';

const API_PATH = '/ec2/capacity-reservations';

interface CreatedReservation {
  capacityReservationId: string;
}

function reservationPath(capacityReservationId: string): string {
  return `${API_PATH}/${encodeURIComponent(capacityReservationId)}`;
}

async function createReservation(path: string, body: unknown): Promise<CreatedReservation> {
  const response = await request<{ capacityReservation: CreatedReservation }>(path, {
    method: 'POST',
    body,
  });
  return response.capacityReservation;
}

export const capacityReservationsApi = {
  list: async (): Promise<CapacityReservationSummary[]> =>
    (await request<{ capacityReservations: CapacityReservationSummary[] }>(API_PATH))
      .capacityReservations,

  get: async (capacityReservationId: string): Promise<CapacityReservationDetail> =>
    (
      await request<{ capacityReservation: CapacityReservationDetail }>(
        reservationPath(capacityReservationId),
      )
    ).capacityReservation,

  create: (input: CreateCapacityReservationInput) => createReservation(API_PATH, input),

  modify: (capacityReservationId: string, input: ModifyCapacityReservationInput): Promise<void> =>
    request<void>(reservationPath(capacityReservationId), { method: 'PATCH', body: input }),

  split: (capacityReservationId: string, input: { instanceCount: number; tags: Ec2Tag[] }) =>
    createReservation(`${reservationPath(capacityReservationId)}/split`, input),

  move: (
    capacityReservationId: string,
    input: { destinationId: string; instanceCount: number },
  ): Promise<void> =>
    request<void>(`${reservationPath(capacityReservationId)}/move`, {
      method: 'POST',
      body: input,
    }),

  setInterruptibleCapacity: (capacityReservationId: string, instanceCount: number): Promise<void> =>
    request<void>(`${reservationPath(capacityReservationId)}/interruptible-capacity`, {
      method: 'PUT',
      body: { instanceCount },
    }),

  createCancellationQuote: async (capacityReservationId: string): Promise<CancellationQuote> =>
    (
      await request<{ quote: CancellationQuote }>(
        `${reservationPath(capacityReservationId)}/cancellation-quote`,
        { method: 'POST' },
      )
    ).quote,

  cancel: (capacityReservationId: string, quoteId?: string): Promise<void> =>
    request<void>(`${reservationPath(capacityReservationId)}/cancel`, {
      method: 'POST',
      body: { quoteId },
    }),

  findBlockOfferings: async (search: CapacityBlockSearch): Promise<CapacityBlockOffering[]> => {
    const query = new URLSearchParams({
      instanceType: search.instanceType,
      instanceCount: String(search.instanceCount),
      durationHours: String(search.durationHours),
    });
    if (search.earliestStartDate) query.set('earliestStartDate', search.earliestStartDate);
    if (search.latestEndDate) query.set('latestEndDate', search.latestEndDate);
    const path = `${API_PATH}/capacity-block-offerings?${query.toString()}`;
    return (await request<{ offerings: CapacityBlockOffering[] }>(path)).offerings;
  },

  purchaseBlock: (input: PurchaseCapacityBlockInput) =>
    createReservation(`${API_PATH}/capacity-blocks`, input),
};
