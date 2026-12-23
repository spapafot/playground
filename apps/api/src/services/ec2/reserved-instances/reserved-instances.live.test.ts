import { expect, it, vi } from 'vitest';
import { describeLive, liveApp } from '../../../test/live-emulator.js';
import type { MarketplaceListing } from './marketplace-listings-service.js';
import type {
  ExchangeQuote,
  ReservedInstancesOfferingSummary,
  ReservedInstancesSummary,
} from './reserved-instances-service.js';

const HTTP_OK = 200;
const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
const ONE_YEAR_SECONDS = 31_536_000;
const ONE_DAY_MS = 86_400_000;
const WAIT_OPTIONS = { timeout: 10_000, interval: 300 };
const app = liveApp();

async function send<Body>(path: string, method = 'GET', body?: unknown) {
  const response = await app.request(`/api/ec2${path}`, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return { status: response.status, body: (text ? JSON.parse(text) : null) as Body };
}

async function getReserved(id: string): Promise<ReservedInstancesSummary | undefined> {
  const { body } = await send<{ reservedInstances: ReservedInstancesSummary[] }>(
    '/reserved-instances',
  );
  return body.reservedInstances.find((reserved) => reserved.reservedInstancesId === id);
}

function waitForState(id: string, state: string): Promise<ReservedInstancesSummary> {
  return vi.waitFor(async () => {
    const reserved = await getReserved(id);
    expect(reserved?.state).toBe(state);
    return reserved as ReservedInstancesSummary;
  }, WAIT_OPTIONS);
}

async function findOffering(
  terms: Record<string, string>,
): Promise<ReservedInstancesOfferingSummary> {
  const search = new URLSearchParams({
    instanceType: 't1.micro',
    platform: 'Linux/UNIX',
    offeringType: 'No Upfront',
    termSeconds: String(ONE_YEAR_SECONDS),
    ...terms,
  });
  const { body } = await send<{ offerings: ReservedInstancesOfferingSummary[] }>(
    `/reserved-instances/offerings?${search}`,
  );
  const [offering] = body.offerings;
  if (!offering) throw new Error('The emulator sells no such Reserved Instances');
  return offering;
}

async function purchase(offeringId: string, instanceCount: number, purchaseTime?: string) {
  const { status, body } = await send<{ purchase: { reservedInstancesId: string } }>(
    '/reserved-instances',
    'POST',
    { offeringId, instanceCount, purchaseTime },
  );
  expect(status).toBe(HTTP_CREATED);
  return body.purchase.reservedInstancesId;
}

// A purchase cannot be removed, so each class is bought once, as one or two free-of-charge
// t1.micro reservations, and the tests of what can be done with it share that purchase
describeLive('EC2 Reserved Instances against the emulator', () => {
  it('should offer the types that are sold, and zonal offerings with their zone', async () => {
    // Act
    const types = await send<{ instanceTypes: string[] }>(
      '/reserved-instances/offered-instance-types',
    );
    const zonal = await findOffering({
      offeringClass: 'standard',
      scope: 'Availability Zone',
      availabilityZone: 'us-east-1b',
    });

    // Assert
    expect(types.body.instanceTypes).toContain('t1.micro');
    expect(zonal).toMatchObject({
      instanceType: 't1.micro',
      scope: 'Availability Zone',
      availabilityZone: 'us-east-1b',
      offeringClass: 'standard',
      offeringType: 'No Upfront',
      fixedPrice: 0,
    });
    expect(zonal.hourlyPrice).toBeGreaterThan(0);
  });

  it('should queue a purchase for a date, tag it and delete it', async () => {
    // Arrange
    const offering = await findOffering({ offeringClass: 'standard' });
    const purchaseTime = new Date(Date.now() + 2 * ONE_DAY_MS).toISOString();

    // Act
    const id = await purchase(offering.offeringId, 1, purchaseTime);
    const tagged = await send(`/tags/${id}`, 'PUT', { tags: [{ key: 'Name', value: 'queued' }] });
    const queued = await getReserved(id);
    const deleted = await send(`/reserved-instances/${id}`, 'DELETE');
    const deletedAgain = await send(`/reserved-instances/${id}`, 'DELETE');

    // Assert
    expect(tagged.status).toBe(HTTP_NO_CONTENT);
    expect(queued).toMatchObject({ state: 'queued', name: 'queued', start: purchaseTime });
    expect(deleted.status).toBe(HTTP_NO_CONTENT);
    expect(deletedAgain.status).toBe(400);
    expect((await getReserved(id))?.state).toBe('queued-deleted');
  });

  it('should split, list for sale and renew a standard purchase', async () => {
    // Arrange
    const offering = await findOffering({ offeringClass: 'standard' });
    const originalId = await purchase(offering.offeringId, 2);
    const original = await waitForState(originalId, 'active');

    // Act: split
    const before = await send<{ reservedInstances: ReservedInstancesSummary[] }>(
      '/reserved-instances',
    );
    const knownIds = new Set(
      before.body.reservedInstances.map((reserved) => reserved.reservedInstancesId),
    );
    const modified = await send('/reserved-instances/modifications', 'POST', {
      reservedInstancesIds: [originalId],
      targetConfigurations: [
        { scope: 'Availability Zone', availabilityZone: 'us-east-1a', instanceCount: 1 },
        { scope: 'Region', instanceCount: 1 },
      ],
    });
    await waitForState(originalId, 'retired');
    const after = await send<{ reservedInstances: ReservedInstancesSummary[] }>(
      '/reserved-instances',
    );
    const parts = after.body.reservedInstances.filter(
      (reserved) => !knownIds.has(reserved.reservedInstancesId),
    );
    const zonal = parts.find((part) => part.scope === 'Availability Zone');
    const regional = parts.find((part) => part.scope === 'Region');

    // Assert
    expect(modified.status).toBe(HTTP_CREATED);
    expect(zonal).toMatchObject({ availabilityZone: 'us-east-1a', instanceCount: 1 });
    expect(regional).toMatchObject({ availabilityZone: null, instanceCount: 1, end: original.end });

    // Act: sell and take the listing back
    const listed = await send<{ listing: { listingId: string } }>(
      '/reserved-instances/listings',
      'POST',
      {
        reservedInstancesId: zonal?.reservedInstancesId,
        instanceCount: 1,
        priceSchedules: [{ term: 11, price: 5 }],
      },
    );
    const { listingId } = listed.body.listing;
    const cancelled = await send(`/reserved-instances/listings/${listingId}`, 'DELETE');
    const listings = await send<{ listings: MarketplaceListing[] }>('/reserved-instances/listings');

    // Assert
    expect(listed.status).toBe(HTTP_CREATED);
    expect(cancelled.status).toBe(HTTP_NO_CONTENT);
    expect(listings.body.listings.find((listing) => listing.listingId === listingId)).toMatchObject(
      {
        reservedInstancesId: zonal?.reservedInstancesId,
        status: 'cancelled',
        cancelledCount: 1,
        priceSchedules: [{ term: 11, price: 5 }],
      },
    );

    // Act: renew
    const renewed = await send<{ purchase: { reservedInstancesId: string } }>(
      `/reserved-instances/${regional?.reservedInstancesId}/renew`,
      'POST',
    );
    const renewal = await getReserved(renewed.body.purchase.reservedInstancesId);

    // Assert
    expect(renewal).toMatchObject({ state: 'queued', instanceCount: 1, start: original.end });
    await send(`/reserved-instances/${renewal?.reservedInstancesId}`, 'DELETE');
  });

  it('should quote and make an exchange of a convertible purchase', async () => {
    // Arrange
    const offering = await findOffering({ offeringClass: 'convertible' });
    const target = await findOffering({ offeringClass: 'convertible', instanceType: 'm3.medium' });
    const id = await purchase(offering.offeringId, 1);
    await waitForState(id, 'active');
    const exchange = { reservedInstancesIds: [id], offeringId: target.offeringId };

    // Act
    const quote = await send<{ quote: ExchangeQuote }>(
      '/reserved-instances/exchange-quotes',
      'POST',
      exchange,
    );
    const accepted = await send('/reserved-instances/exchanges', 'POST', exchange);

    // Assert
    expect(quote.status).toBe(HTTP_OK);
    expect(quote.body.quote).toMatchObject({
      isValidExchange: true,
      validationFailureReason: null,
      instanceCount: 1,
    });
    expect(accepted.status).toBe(HTTP_CREATED);
    expect((await getReserved(id))?.state).toBe('retired');
  });
});
