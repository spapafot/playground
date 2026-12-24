import { describe, expect, it } from 'vitest';

import {
  deleteQueuedBlocker,
  effectiveRate,
  exchangeBlocker,
  formatPrice,
  isUnchanged,
  linearPrice,
  modifyBlocker,
  monthsRemaining,
  orderDateError,
  priceError,
  renewBlocker,
  sellBlocker,
  termLabel,
} from './reserved-instances-rules';
import {
  createListing,
  createOffering,
  createReservedInstances,
  ONE_YEAR_SECONDS,
} from './reserved-instances-test-data';

const convertible = createReservedInstances({ offeringClass: 'convertible' });
const retired = createReservedInstances({ state: 'retired' });
const queued = createReservedInstances({ state: 'queued' });
const zonal = createReservedInstances({
  scope: 'Availability Zone',
  availabilityZone: 'us-east-1a',
});

describe('termLabel', () => {
  it.each([
    [ONE_YEAR_SECONDS, '1 year'],
    [ONE_YEAR_SECONDS * 3, '3 years'],
    [ONE_YEAR_SECONDS / 12, '1 month'],
    [ONE_YEAR_SECONDS / 2, '6 months'],
    [null, '-'],
  ])('should name a term of %s seconds "%s"', (seconds, label) => {
    expect(termLabel(seconds)).toBe(label);
  });
});

describe('prices', () => {
  it('should keep the small amounts of an hourly price', () => {
    expect(formatPrice(0.0425, 'USD')).toBe('$0.0425');
    expect(formatPrice(100, null)).toBe('$100.00');
  });

  it('should spread the upfront price over the hours of the term', () => {
    expect(effectiveRate(createOffering({ fixedPrice: 876, hourlyPrice: 0.02 }))).toBeCloseTo(0.12);
  });

  it('should lower the price of a listing by the same amount every month', () => {
    expect([12, 6, 1].map((monthsLeft) => linearPrice('120', 12, monthsLeft))).toEqual([
      '120.00',
      '60.00',
      '10.00',
    ]);
    expect(linearPrice('', 12, 6)).toBe('');
  });

  it.each(['', '-1', '1.234', 'ten'])('should refuse "%s" as a price', (price) => {
    expect(priceError(price)).not.toBeNull();
  });
});

describe('orderDateError', () => {
  const now = new Date('2030-01-15T10:00:00Z');

  it.each(['', '2030-01-16', '2033-01-15'])('should accept "%s"', (date) => {
    expect(orderDateError(date, now)).toBeNull();
  });

  it.each(['2030-01-15', '2029-12-01', '2033-01-16', '2030-01'])('should refuse "%s"', (date) => {
    expect(orderDateError(date, now)).not.toBeNull();
  });
});

describe('monthsRemaining', () => {
  it('should count a part month as one', () => {
    const now = Date.parse('2030-01-02T00:00:00Z');
    expect(monthsRemaining(createReservedInstances(), now)).toBe(12);
    expect(monthsRemaining(createReservedInstances({ end: '2030-01-05T00:00:00Z' }), now)).toBe(1);
  });
});

describe('what the selection allows', () => {
  it('should modify active Reserved Instances with the same terms and end date', () => {
    expect(modifyBlocker([createReservedInstances(), zonal], [])).toBeNull();
    expect(modifyBlocker([retired], [])).toContain('active');
    expect(
      modifyBlocker(
        [createReservedInstances(), createReservedInstances({ end: '2032-01-01' })],
        [],
      ),
    ).toContain('end date');
  });

  it('should not modify Reserved Instances while one of them is listed', () => {
    const selected = [zonal, createReservedInstances()];

    expect(modifyBlocker(selected, [createListing()])).toContain('Cancel the listing first');
    expect(modifyBlocker(selected, [createListing({ status: 'cancelled' })])).toBeNull();
  });

  it('should exchange active Convertible Reserved Instances', () => {
    expect(exchangeBlocker([convertible])).toBeNull();
    expect(exchangeBlocker([convertible, createReservedInstances()])).not.toBeNull();
  });

  it('should sell active Standard Reserved Instances that are not listed', () => {
    expect(sellBlocker(createReservedInstances(), [])).toBeNull();
    expect(sellBlocker(createReservedInstances(), [createListing({ status: 'cancelled' })])).toBe(
      null,
    );
    expect(sellBlocker(createReservedInstances(), [createListing()])).toContain('already listed');
    expect(sellBlocker(convertible, [])).toContain('Standard');
  });

  it('should renew active regional and delete queued purchases', () => {
    expect(renewBlocker(createReservedInstances())).toBeNull();
    expect(renewBlocker(zonal)).not.toBeNull();
    expect(deleteQueuedBlocker([queued])).toBeNull();
    expect(deleteQueuedBlocker([queued, retired])).not.toBeNull();
  });
});

describe('isUnchanged', () => {
  it('should compare the configurations in any order', () => {
    const selection = [createReservedInstances(), zonal];
    expect(
      isUnchanged(selection, [
        { scope: 'Availability Zone', availabilityZone: 'us-east-1a', instanceCount: 3 },
        { scope: 'Region', instanceCount: 3 },
      ]),
    ).toBe(true);
    expect(isUnchanged(selection, [{ scope: 'Region', instanceCount: 6 }])).toBe(false);
  });
});
