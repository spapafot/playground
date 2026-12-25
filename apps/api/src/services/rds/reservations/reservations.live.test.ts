import { afterAll, expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { CapacityReservationDto } from './capacity-reservations-service.js';
import type { ReservedInstanceDto, ReservedOfferingDto } from './reserved-instances-service.js';

const NAME_PREFIX = 'lc-rds-reservations';
const PRODUCT = 'postgresql';
const DAY_MS = 86_400_000;
const POLL_ATTEMPTS = 20;
const POLL_INTERVAL_MS = 250;

const app = liveApp();
const name = uniqueName(`${NAME_PREFIX}-cap`);
let capacityId = '';

async function send(path: string, method: string, body?: unknown): Promise<Response> {
  return app.request(`/api/rds${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function getJson<Body>(path: string): Promise<Body> {
  const response = await app.request(`/api/rds${path}`);
  expect(response.status).toBe(200);
  return (await response.json()) as Body;
}

async function readCapacity(): Promise<CapacityReservationDto> {
  return (
    await getJson<{ capacityReservation: CapacityReservationDto }>(
      `/capacity-reservations/${capacityId}`,
    )
  ).capacityReservation;
}

/** A change makes the reservation pending for a moment, and only an active one can change. */
async function readActiveCapacity(): Promise<CapacityReservationDto> {
  let current = await readCapacity();
  for (let attempt = 0; attempt < POLL_ATTEMPTS && current.state === 'pending'; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
    current = await readCapacity();
  }
  return current;
}

describeLive('RDS reservations', () => {
  afterAll(async () => {
    if (capacityId) await send(`/capacity-reservations/${capacityId}/cancel`, 'POST');
  });

  // No purchase here: a reserved instance cannot be deleted, and the account may hold 40
  it('should list the offerings of exactly one product', async () => {
    const { products } = await getJson<{ products: string[] }>('/reserved-offerings/products');
    const { offerings } = await getJson<{ offerings: ReservedOfferingDto[] }>(
      `/reserved-offerings?product=${PRODUCT}`,
    );
    const { reservedInstances } = await getJson<{ reservedInstances: ReservedInstanceDto[] }>(
      '/reserved-instances',
    );

    expect(products).toContain(PRODUCT);
    expect(offerings.length).toBeGreaterThan(0);
    expect(new Set(offerings.map((offering) => offering.productDescription))).toEqual(
      new Set([PRODUCT]),
    );
    expect(Array.isArray(reservedInstances)).toBe(true);
  });

  it('should create, modify and cancel a capacity reservation', async () => {
    // Create
    const created = await send('/capacity-reservations', 'POST', {
      name,
      engine: 'postgres',
      instanceClass: 'db.t3.micro',
      capacityPerZone: 1,
      availabilityZones: ['us-east-1a', 'us-east-1b'],
      tags: [{ key: 'team', value: 'orders' }],
    });
    expect(created.status).toBe(201);
    capacityId = ((await created.json()) as { capacityReservation: CapacityReservationDto })
      .capacityReservation.id;
    expect(await readCapacity()).toMatchObject({
      name,
      capacityPerZone: 1,
      endDate: null,
      tags: [{ key: 'team', value: 'orders' }],
    });

    // The capacity and the end date change on their own
    const endDate = new Date(Date.now() + DAY_MS).toISOString();
    expect((await send(`/capacity-reservations/${capacityId}`, 'PATCH', { endDate })).status).toBe(
      200,
    );
    await readActiveCapacity();
    expect(
      (await send(`/capacity-reservations/${capacityId}`, 'PATCH', { capacityPerZone: 2 })).status,
    ).toBe(200);
    const modified = await readActiveCapacity();
    expect(modified).toMatchObject({ state: 'active', capacityPerZone: 2 });
    expect(modified.endDate?.slice(0, 19)).toBe(endDate.slice(0, 19));
    await send(`/capacity-reservations/${capacityId}`, 'PATCH', { endDate: null });
    expect((await readActiveCapacity()).endDate).toBeNull();

    // A cancelled reservation stays listed and cannot change
    expect((await send(`/capacity-reservations/${capacityId}/cancel`, 'POST')).status).toBe(204);
    const change = await send(`/capacity-reservations/${capacityId}`, 'PATCH', {
      capacityPerZone: 3,
    });
    expect(change.status).toBe(409);
    expect((await readCapacity()).state).toBe('cancelled');
  });

  it('should answer 404 for a reservation that does not exist', async () => {
    for (const path of ['/capacity-reservations/dbcr-000000000000', '/reserved-instances/none']) {
      expect((await app.request(`/api/rds${path}`)).status).toBe(404);
    }
  });
});
