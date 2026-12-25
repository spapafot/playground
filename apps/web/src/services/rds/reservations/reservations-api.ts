import { request } from '../../../api/client';
import { encode, RDS_API_PATH } from '../rds-api';
import type {
  CapacityReservation,
  CreateCapacityReservationInput,
  ModifyCapacityReservationInput,
  PurchaseReservedInstanceInput,
  ReservedInstance,
  ReservedOffering,
} from './reservations-types';

const RESERVED_INSTANCES_PATH = `${RDS_API_PATH}/reserved-instances`;
const OFFERINGS_PATH = `${RDS_API_PATH}/reserved-offerings`;
const CAPACITY_PATH = `${RDS_API_PATH}/capacity-reservations`;

/** The reservations area's calls; see docs/screens/rds-reservations.md "API". */
export const reservationsApi = {
  listReservedInstances: async (): Promise<ReservedInstance[]> =>
    (await request<{ reservedInstances: ReservedInstance[] }>(RESERVED_INSTANCES_PATH))
      .reservedInstances,

  getReservedInstance: async (id: string): Promise<ReservedInstance> =>
    (
      await request<{ reservedInstance: ReservedInstance }>(
        `${RESERVED_INSTANCES_PATH}/${encode(id)}`,
      )
    ).reservedInstance,

  purchaseReservedInstance: async (
    input: PurchaseReservedInstanceInput,
  ): Promise<ReservedInstance> =>
    (
      await request<{ reservedInstance: ReservedInstance }>(RESERVED_INSTANCES_PATH, {
        method: 'POST',
        body: input,
      })
    ).reservedInstance,

  listProducts: async (): Promise<string[]> =>
    (await request<{ products: string[] }>(`${OFFERINGS_PATH}/products`)).products,

  listOfferings: async (product: string): Promise<ReservedOffering[]> =>
    (
      await request<{ offerings: ReservedOffering[] }>(
        `${OFFERINGS_PATH}?product=${encode(product)}`,
      )
    ).offerings,

  listCapacityReservations: async (): Promise<CapacityReservation[]> =>
    (await request<{ capacityReservations: CapacityReservation[] }>(CAPACITY_PATH))
      .capacityReservations,

  getCapacityReservation: async (id: string): Promise<CapacityReservation> =>
    (await request<{ capacityReservation: CapacityReservation }>(`${CAPACITY_PATH}/${encode(id)}`))
      .capacityReservation,

  createCapacityReservation: async (
    input: CreateCapacityReservationInput,
  ): Promise<CapacityReservation> =>
    (
      await request<{ capacityReservation: CapacityReservation }>(CAPACITY_PATH, {
        method: 'POST',
        body: input,
      })
    ).capacityReservation,

  modifyCapacityReservation: async (
    id: string,
    input: ModifyCapacityReservationInput,
  ): Promise<CapacityReservation> =>
    (
      await request<{ capacityReservation: CapacityReservation }>(
        `${CAPACITY_PATH}/${encode(id)}`,
        { method: 'PATCH', body: input },
      )
    ).capacityReservation,

  cancelCapacityReservation: (id: string): Promise<void> =>
    request<void>(`${CAPACITY_PATH}/${encode(id)}/cancel`, { method: 'POST' }),
};
