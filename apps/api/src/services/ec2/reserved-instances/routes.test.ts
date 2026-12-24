import {
  AcceptReservedInstancesExchangeQuoteCommand,
  CancelReservedInstancesListingCommand,
  CreateReservedInstancesListingCommand,
  DeleteQueuedReservedInstancesCommand,
  DescribeReservedInstancesCommand,
  DescribeReservedInstancesListingsCommand,
  DescribeReservedInstancesOfferingsCommand,
  EC2Client,
  GetReservedInstancesExchangeQuoteCommand,
  ModifyReservedInstancesCommand,
  PurchaseReservedInstancesOfferingCommand,
} from '@aws-sdk/client-ec2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoutes, createTestContext } from '../ec2-test-context.js';
import { createReservedInstancesRoutes } from './routes.js';

const RESERVED_ID = 'ec200000-0000-8000-8000-0000000000a1';
const NEW_ID = 'ec200000-0000-8000-8000-0000000000a2';
const LISTING_ID = 'ec200000-0000-8000-8000-0000000000b1';
const OFFERING_ID = 'rio-6563322d72696f';
const ONE_YEAR_SECONDS = 31_536_000;

const ec2Mock = mockClient(EC2Client);
const routes = createReservedInstancesRoutes(createTestContext());

const regional = {
  ReservedInstancesId: RESERVED_ID,
  InstanceType: 'm3.medium' as const,
  Scope: 'Region' as const,
  InstanceCount: 4,
  Duration: ONE_YEAR_SECONDS,
  Start: new Date('2030-01-01T00:00:00Z'),
  End: new Date('2031-01-01T00:00:00Z'),
  OfferingClass: 'standard' as const,
  OfferingType: 'Partial Upfront' as const,
  FixedPrice: 104.46,
  UsagePrice: 0.01,
  RecurringCharges: [{ Frequency: 'Hourly' as const, Amount: 0.02 }],
  CurrencyCode: 'USD' as const,
  ProductDescription: 'Linux/UNIX' as const,
  InstanceTenancy: 'default' as const,
  State: 'active' as const,
  Tags: [{ Key: 'Name', Value: 'web' }],
};

function lastInput(command: Parameters<typeof ec2Mock.commandCalls>[0]): unknown {
  return ec2Mock.commandCalls(command).at(-1)?.args[0].input;
}

beforeEach(() => {
  ec2Mock.reset();
});

describe('EC2 Reserved Instances routes', () => {
  describe('GET /', () => {
    it('should list the purchases with their terms and the hourly price', async () => {
      // Arrange
      ec2Mock.on(DescribeReservedInstancesCommand).resolves({ ReservedInstances: [regional] });

      // Act
      const response = await callRoutes(routes, '/');

      // Assert
      expect(response).toEqual({
        status: 200,
        body: {
          reservedInstances: [
            {
              reservedInstancesId: RESERVED_ID,
              name: 'web',
              instanceType: 'm3.medium',
              scope: 'Region',
              availabilityZone: null,
              termSeconds: ONE_YEAR_SECONDS,
              offeringClass: 'standard',
              offeringType: 'Partial Upfront',
              fixedPrice: 104.46,
              hourlyPrice: 0.03,
              currencyCode: 'USD',
              platform: 'Linux/UNIX',
              tenancy: 'default',
              instanceCount: 4,
              state: 'active',
              start: '2030-01-01T00:00:00.000Z',
              end: '2031-01-01T00:00:00.000Z',
              tags: [{ key: 'Name', value: 'web' }],
            },
          ],
        },
      });
    });
  });

  describe('GET /offerings', () => {
    it('should search every page for the chosen terms and zone', async () => {
      // Arrange
      ec2Mock
        .on(DescribeReservedInstancesOfferingsCommand)
        .resolvesOnce({
          ReservedInstancesOfferings: [{ ReservedInstancesOfferingId: 'rio-01' }],
          NextToken: 'next',
        })
        .resolvesOnce({ ReservedInstancesOfferings: [{ ReservedInstancesOfferingId: 'rio-02' }] });

      // Act
      const response = await callRoutes(
        routes,
        '/offerings?instanceType=m3.medium&platform=Linux%2FUNIX&offeringClass=standard' +
          '&offeringType=No%20Upfront&termSeconds=31536000&scope=Availability%20Zone' +
          '&availabilityZone=us-east-1a',
      );

      // Assert
      expect(response.body).toMatchObject({
        offerings: [{ offeringId: 'rio-01' }, { offeringId: 'rio-02' }],
      });
      expect(
        ec2Mock.commandCalls(DescribeReservedInstancesOfferingsCommand)[0]?.args[0].input,
      ).toMatchObject({
        InstanceType: 'm3.medium',
        ProductDescription: 'Linux/UNIX',
        OfferingClass: 'standard',
        OfferingType: 'No Upfront',
        MinDuration: ONE_YEAR_SECONDS,
        MaxDuration: ONE_YEAR_SECONDS,
        AvailabilityZone: 'us-east-1a',
        IncludeMarketplace: false,
        Filters: [{ Name: 'scope', Values: ['Availability Zone'] }],
      });
    });

    it('should refuse a term EC2 does not sell', async () => {
      // Act
      const response = await callRoutes(
        routes,
        '/offerings?instanceType=m3.medium&platform=Windows&termSeconds=100',
      );

      // Assert
      expect(response.status).toBe(400);
      expect(ec2Mock.calls()).toHaveLength(0);
    });
  });

  it('should list each instance type that has an offering once', async () => {
    // Arrange
    ec2Mock.on(DescribeReservedInstancesOfferingsCommand).resolves({
      ReservedInstancesOfferings: [
        { InstanceType: 'm3.medium' },
        { InstanceType: 'a1.large' },
        { InstanceType: 'm3.medium' },
      ],
    });

    // Act
    const response = await callRoutes(routes, '/offered-instance-types');

    // Assert
    expect(response.body).toEqual({ instanceTypes: ['a1.large', 'm3.medium'] });
  });

  describe('POST /', () => {
    it('should queue the purchase for the given time', async () => {
      // Arrange
      ec2Mock
        .on(PurchaseReservedInstancesOfferingCommand)
        .resolves({ ReservedInstancesId: RESERVED_ID });

      // Act
      const response = await callRoutes(routes, '/', 'POST', {
        offeringId: OFFERING_ID,
        instanceCount: 2,
        purchaseTime: '2030-01-08T00:00:00Z',
      });

      // Assert
      expect(response).toEqual({
        status: 201,
        body: { purchase: { reservedInstancesId: RESERVED_ID } },
      });
      expect(lastInput(PurchaseReservedInstancesOfferingCommand)).toEqual({
        ReservedInstancesOfferingId: OFFERING_ID,
        InstanceCount: 2,
        PurchaseTime: new Date('2030-01-08T00:00:00Z'),
      });
    });

    it('should refuse a purchase of no instances', async () => {
      // Act
      const response = await callRoutes(routes, '/', 'POST', {
        offeringId: OFFERING_ID,
        instanceCount: 0,
      });

      // Assert
      expect(response.status).toBe(400);
      expect(ec2Mock.calls()).toHaveLength(0);
    });
  });

  describe('POST /:reservedInstancesId/renew', () => {
    it('should queue the same offering for the moment the term ends', async () => {
      // Arrange
      ec2Mock.on(DescribeReservedInstancesCommand).resolves({ ReservedInstances: [regional] });
      ec2Mock.on(DescribeReservedInstancesOfferingsCommand).resolves({
        ReservedInstancesOfferings: [{ ReservedInstancesOfferingId: OFFERING_ID }],
      });
      ec2Mock
        .on(PurchaseReservedInstancesOfferingCommand)
        .resolves({ ReservedInstancesId: NEW_ID });

      // Act
      const response = await callRoutes(routes, `/${RESERVED_ID}/renew`, 'POST');

      // Assert
      expect(response).toEqual({
        status: 201,
        body: { purchase: { reservedInstancesId: NEW_ID } },
      });
      expect(lastInput(PurchaseReservedInstancesOfferingCommand)).toEqual({
        ReservedInstancesOfferingId: OFFERING_ID,
        InstanceCount: 4,
        PurchaseTime: regional.End,
      });
    });

    it('should refuse to renew zonal Reserved Instances', async () => {
      // Arrange
      ec2Mock.on(DescribeReservedInstancesCommand).resolves({
        ReservedInstances: [
          { ...regional, Scope: 'Availability Zone', AvailabilityZone: 'us-east-1a' },
        ],
      });
      ec2Mock.on(DescribeReservedInstancesOfferingsCommand).resolves({
        ReservedInstancesOfferings: [{ ReservedInstancesOfferingId: OFFERING_ID }],
      });

      // Act
      const response = await callRoutes(routes, `/${RESERVED_ID}/renew`, 'POST');

      // Assert
      expect(response.status).toBe(400);
      expect(ec2Mock.commandCalls(PurchaseReservedInstancesOfferingCommand)).toHaveLength(0);
    });
  });

  describe('POST /modifications', () => {
    it('should send a zone for the zonal scope only', async () => {
      // Arrange
      ec2Mock
        .on(ModifyReservedInstancesCommand)
        .resolves({ ReservedInstancesModificationId: 'rimod-1' });

      // Act
      const response = await callRoutes(routes, '/modifications', 'POST', {
        reservedInstancesIds: [RESERVED_ID],
        targetConfigurations: [
          { scope: 'Availability Zone', availabilityZone: 'us-east-1a', instanceCount: 1 },
          { scope: 'Region', instanceCount: 3 },
        ],
      });

      // Assert
      expect(response).toEqual({
        status: 201,
        body: { modification: { modificationId: 'rimod-1' } },
      });
      expect(lastInput(ModifyReservedInstancesCommand)).toEqual({
        ReservedInstancesIds: [RESERVED_ID],
        TargetConfigurations: [
          { Scope: 'Availability Zone', AvailabilityZone: 'us-east-1a', InstanceCount: 1 },
          { Scope: 'Region', InstanceCount: 3 },
        ],
      });
    });

    it('should refuse the zonal scope without a zone', async () => {
      // Act
      const response = await callRoutes(routes, '/modifications', 'POST', {
        reservedInstancesIds: [RESERVED_ID],
        targetConfigurations: [{ scope: 'Availability Zone', instanceCount: 1 }],
      });

      // Assert
      expect(response.status).toBe(400);
      expect(ec2Mock.calls()).toHaveLength(0);
    });
  });

  describe('exchanges', () => {
    it('should quote an exchange with the number of new Reserved Instances', async () => {
      // Arrange
      ec2Mock.on(GetReservedInstancesExchangeQuoteCommand).resolves({
        IsValidExchange: true,
        PaymentDue: '974.98',
        CurrencyCode: 'USD',
        OutputReservedInstancesWillExpireAt: new Date('2031-01-01T00:00:00Z'),
        ReservedInstanceValueRollup: {
          HourlyPrice: '0.06',
          RemainingUpfrontValue: '0.00',
          RemainingTotalValue: '487.49',
        },
        TargetConfigurationValueRollup: {
          HourlyPrice: '0.00',
          RemainingUpfrontValue: '974.98',
          RemainingTotalValue: '974.98',
        },
        TargetConfigurationValueSet: [
          { TargetConfiguration: { InstanceCount: 2, OfferingId: OFFERING_ID } },
        ],
      });

      // Act
      const response = await callRoutes(routes, '/exchange-quotes', 'POST', {
        reservedInstancesIds: [RESERVED_ID],
        offeringId: OFFERING_ID,
      });

      // Assert
      expect(response).toEqual({
        status: 200,
        body: {
          quote: {
            isValidExchange: true,
            validationFailureReason: null,
            paymentDue: '974.98',
            currencyCode: 'USD',
            instanceCount: 2,
            expiresAt: '2031-01-01T00:00:00.000Z',
            currentValue: {
              hourlyPrice: '0.06',
              remainingUpfrontValue: '0.00',
              remainingTotalValue: '487.49',
            },
            newValue: {
              hourlyPrice: '0.00',
              remainingUpfrontValue: '974.98',
              remainingTotalValue: '974.98',
            },
          },
        },
      });
    });

    it('should accept the exchange', async () => {
      // Arrange
      ec2Mock
        .on(AcceptReservedInstancesExchangeQuoteCommand)
        .resolves({ ExchangeId: 'exchange-1' });

      // Act
      const response = await callRoutes(routes, '/exchanges', 'POST', {
        reservedInstancesIds: [RESERVED_ID],
        offeringId: OFFERING_ID,
      });

      // Assert
      expect(response).toEqual({ status: 201, body: { exchange: { exchangeId: 'exchange-1' } } });
      expect(lastInput(AcceptReservedInstancesExchangeQuoteCommand)).toEqual({
        ReservedInstanceIds: [RESERVED_ID],
        TargetConfigurations: [{ OfferingId: OFFERING_ID }],
      });
    });
  });

  describe('DELETE /:reservedInstancesId', () => {
    it('should answer the reason when the purchase is no longer queued', async () => {
      // Arrange
      ec2Mock.on(DeleteQueuedReservedInstancesCommand).resolves({
        FailedQueuedPurchaseDeletions: [
          {
            ReservedInstancesId: RESERVED_ID,
            Error: {
              Code: 'reserved-instances-not-in-queued-state',
              Message: 'The Reserved Instance is not queued',
            },
          },
        ],
      });

      // Act
      const response = await callRoutes(routes, `/${RESERVED_ID}`, 'DELETE');

      // Assert
      expect(response).toMatchObject({
        status: 400,
        body: { error: { message: 'The Reserved Instance is not queued' } },
      });
    });

    it('should delete a queued purchase', async () => {
      // Arrange
      ec2Mock.on(DeleteQueuedReservedInstancesCommand).resolves({
        SuccessfulQueuedPurchaseDeletions: [{ ReservedInstancesId: RESERVED_ID }],
      });

      // Act
      const response = await callRoutes(routes, `/${RESERVED_ID}`, 'DELETE');

      // Assert
      expect(response.status).toBe(204);
    });
  });

  describe('/listings', () => {
    it('should list the listings with the count of each state', async () => {
      // Arrange
      ec2Mock.on(DescribeReservedInstancesListingsCommand).resolves({
        ReservedInstancesListings: [
          {
            ReservedInstancesListingId: LISTING_ID,
            ReservedInstancesId: RESERVED_ID,
            Status: 'active',
            CreateDate: new Date('2030-01-08T00:00:00Z'),
            UpdateDate: new Date('2030-01-08T00:00:00Z'),
            InstanceCounts: [
              { State: 'available', InstanceCount: 2 },
              { State: 'sold', InstanceCount: 1 },
            ],
            PriceSchedules: [{ Term: 11, Price: 80, CurrencyCode: 'USD', Active: true }],
          },
        ],
      });

      // Act
      const response = await callRoutes(routes, '/listings');

      // Assert
      expect(response.body).toEqual({
        listings: [
          {
            listingId: LISTING_ID,
            reservedInstancesId: RESERVED_ID,
            status: 'active',
            createDate: '2030-01-08T00:00:00.000Z',
            updateDate: '2030-01-08T00:00:00.000Z',
            availableCount: 2,
            soldCount: 1,
            cancelledCount: 0,
            pendingCount: 0,
            priceSchedules: [{ term: 11, price: 80, active: true }],
          },
        ],
      });
    });

    it('should create a listing with a price for each month', async () => {
      // Arrange
      ec2Mock.on(CreateReservedInstancesListingCommand).resolves({
        ReservedInstancesListings: [{ ReservedInstancesListingId: LISTING_ID }],
      });

      // Act
      const response = await callRoutes(routes, '/listings', 'POST', {
        reservedInstancesId: RESERVED_ID,
        instanceCount: 2,
        priceSchedules: [
          { term: 2, price: 20 },
          { term: 1, price: 10 },
        ],
      });

      // Assert
      expect(response).toEqual({ status: 201, body: { listing: { listingId: LISTING_ID } } });
      expect(lastInput(CreateReservedInstancesListingCommand)).toEqual({
        ReservedInstancesId: RESERVED_ID,
        InstanceCount: 2,
        PriceSchedules: [
          { Term: 2, Price: 20, CurrencyCode: 'USD' },
          { Term: 1, Price: 10, CurrencyCode: 'USD' },
        ],
        ClientToken: expect.any(String),
      });
    });

    it('should cancel a listing', async () => {
      // Arrange
      ec2Mock.on(CancelReservedInstancesListingCommand).resolves({});

      // Act
      const response = await callRoutes(routes, `/listings/${LISTING_ID}`, 'DELETE');

      // Assert
      expect(response.status).toBe(204);
      expect(lastInput(CancelReservedInstancesListingCommand)).toEqual({
        ReservedInstancesListingId: LISTING_ID,
      });
    });
  });
});
