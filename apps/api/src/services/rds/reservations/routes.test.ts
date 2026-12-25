import {
  CancelDBCapacityReservationCommand,
  CreateDBCapacityReservationCommand,
  type DBCapacityReservation,
  DescribeDBCapacityReservationsCommand,
  DescribeReservedDBInstancesCommand,
  DescribeReservedDBInstancesOfferingsCommand,
  ModifyDBCapacityReservationCommand,
  PurchaseReservedDBInstancesOfferingCommand,
  RDSClient,
  type ReservedDBInstancesOffering,
} from '@aws-sdk/client-rds';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestRdsContext, rdsFault, withApiErrors } from '../rds-test-context.js';
import { createReservationsRoutes } from './routes.js';

const rdsMock = mockClient(RDSClient);
const ACCOUNT = '000000000000';
// An offering ID only looks like a UUID: "276e" starts with a digit that no UUID has there
const OFFERING_ID = '13ef5953-2eb8-7d90-276e-5ef3dda85c5c';
const CAPACITY_ID = 'dbcr-764cd49dda9aec368cc87490';
const CAPACITY_PATH = `/capacity-reservations/${CAPACITY_ID}`;

function routes() {
  return withApiErrors(createReservationsRoutes(createTestRdsContext()));
}

function offering(
  overrides: Partial<ReservedDBInstancesOffering> = {},
): ReservedDBInstancesOffering {
  return {
    ReservedDBInstancesOfferingId: OFFERING_ID,
    DBInstanceClass: 'db.t3.micro',
    Duration: 31_536_000,
    FixedPrice: 52.04,
    UsagePrice: 0,
    CurrencyCode: 'USD',
    ProductDescription: 'postgresql',
    OfferingType: 'Partial Upfront',
    MultiAZ: false,
    RecurringCharges: [{ RecurringChargeAmount: 0.00594, RecurringChargeFrequency: 'Hourly' }],
    ...overrides,
  };
}

function capacityReservation(overrides: Partial<DBCapacityReservation> = {}) {
  return {
    DBCapacityReservationIdentifier: CAPACITY_ID,
    DBCapacityReservationName: 'orders-capacity',
    DBCapacityReservationArn: `arn:aws:rds:us-east-1:${ACCOUNT}:db-capacity-reservation:${CAPACITY_ID}`,
    Engine: 'postgres',
    DBInstanceClass: 'db.m5.large',
    ReservedCapacityPerAvailabilityZone: 2,
    AvailableCapacityPerAvailabilityZoneList: [
      { AvailabilityZone: 'us-east-1a', AvailableCapacity: 2 },
    ],
    State: 'active',
    CreateDate: new Date('2026-12-01T00:00:00Z'),
    TagList: [{ Key: 'team', Value: 'orders' }],
    ...overrides,
  } satisfies DBCapacityReservation;
}

describe('RDS reservations routes', () => {
  beforeEach(() => {
    rdsMock.reset();
  });

  describe('reserved instances', () => {
    it('should list the reservations with the hourly price', async () => {
      const { ReservedDBInstancesOfferingId, ...terms } = offering();
      rdsMock.on(DescribeReservedDBInstancesCommand).resolves({
        ReservedDBInstances: [
          {
            ...terms,
            ReservedDBInstancesOfferingId,
            ReservedDBInstanceId: 'orders-reserved',
            ReservedDBInstanceArn: `arn:aws:rds:us-east-1:${ACCOUNT}:ri:orders-reserved`,
            State: 'active',
            DBInstanceCount: 2,
            LeaseId: 'lease-1',
            StartTime: new Date('2026-12-01T00:00:00Z'),
          },
        ],
      });

      const { status, body } = await callRoute(routes(), '/reserved-instances');

      expect(status).toBe(200);
      expect(body).toEqual({
        reservedInstances: [
          {
            reservedInstanceId: 'orders-reserved',
            arn: `arn:aws:rds:us-east-1:${ACCOUNT}:ri:orders-reserved`,
            offeringId: OFFERING_ID,
            leaseId: 'lease-1',
            state: 'active',
            instanceCount: 2,
            startTime: '2026-12-01T00:00:00.000Z',
            productDescription: 'postgresql',
            instanceClass: 'db.t3.micro',
            multiAZ: false,
            durationSeconds: 31_536_000,
            offeringType: 'Partial Upfront',
            fixedPrice: 52.04,
            hourlyPrice: 0.00594,
            currencyCode: 'USD',
          },
        ],
      });
    });

    it('should answer 404 for a missing reservation', async () => {
      rdsMock
        .on(DescribeReservedDBInstancesCommand)
        .rejects(rdsFault('ReservedDBInstanceNotFoundFault', 404));

      const { status } = await callRoute(routes(), '/reserved-instances/gone');

      expect(status).toBe(404);
    });

    it('should list each product once', async () => {
      rdsMock
        .on(DescribeReservedDBInstancesOfferingsCommand)
        .resolvesOnce({
          ReservedDBInstancesOfferings: [offering(), offering({ ProductDescription: 'mysql' })],
          Marker: 'next',
        })
        .resolves({ ReservedDBInstancesOfferings: [offering()] });

      const { body } = await callRoute(routes(), '/reserved-offerings/products');

      expect(body).toEqual({ products: ['mysql', 'postgresql'] });
    });

    it('should leave out the products that only contain the name', async () => {
      rdsMock.on(DescribeReservedDBInstancesOfferingsCommand).resolves({
        ReservedDBInstancesOfferings: [
          offering({ ProductDescription: 'aurora-postgresql' }),
          offering(),
        ],
      });

      const { body } = await callRoute(routes(), '/reserved-offerings?product=postgresql');

      expect(body).toEqual({
        offerings: [
          expect.objectContaining({ offeringId: OFFERING_ID, productDescription: 'postgresql' }),
        ],
      });
    });

    it('should purchase an offering without an ID of its own', async () => {
      rdsMock
        .on(PurchaseReservedDBInstancesOfferingCommand)
        .resolves({ ReservedDBInstance: { ReservedDBInstanceId: 'generated' } });

      const { status, body } = await callRoute(routes(), '/reserved-instances', 'POST', {
        offeringId: OFFERING_ID,
        instanceCount: 3,
        tags: [{ key: 'team', value: 'orders' }],
      });

      expect(status).toBe(201);
      expect(body).toMatchObject({ reservedInstance: { reservedInstanceId: 'generated' } });
      const [call] = rdsMock.commandCalls(PurchaseReservedDBInstancesOfferingCommand);
      expect(call?.args[0].input).toEqual({
        ReservedDBInstancesOfferingId: OFFERING_ID,
        ReservedDBInstanceId: undefined,
        DBInstanceCount: 3,
        Tags: [{ Key: 'team', Value: 'orders' }],
      });
    });

    it('should answer 409 for an ID that is taken', async () => {
      rdsMock
        .on(PurchaseReservedDBInstancesOfferingCommand)
        .rejects(rdsFault('ReservedDBInstanceAlreadyExistsFault', 404));

      const { status } = await callRoute(routes(), '/reserved-instances', 'POST', {
        offeringId: OFFERING_ID,
        reservedInstanceId: 'orders-reserved',
        instanceCount: 1,
      });

      expect(status).toBe(409);
    });

    it.each([
      ['a count of 0', { offeringId: OFFERING_ID, instanceCount: 0 }],
      [
        'an ID with an underscore',
        { offeringId: OFFERING_ID, instanceCount: 1, reservedInstanceId: 'a_b' },
      ],
      ['no offering', { instanceCount: 1 }],
      ['an empty offering ID', { offeringId: '', instanceCount: 1 }],
    ])('should refuse %s', async (_case, input) => {
      const { status } = await callRoute(routes(), '/reserved-instances', 'POST', input);

      expect(status).toBe(400);
      expect(rdsMock.calls()).toHaveLength(0);
    });
  });

  describe('capacity reservations', () => {
    const newReservation = {
      name: 'orders-capacity',
      engine: 'postgres',
      instanceClass: 'db.m5.large',
      capacityPerZone: 2,
      availabilityZones: ['us-east-1a'],
    };

    it('should show a reservation with the free capacity of each zone', async () => {
      rdsMock
        .on(DescribeDBCapacityReservationsCommand)
        .resolves({ DBCapacityReservations: [capacityReservation()] });

      const { status, body } = await callRoute(routes(), CAPACITY_PATH);

      expect(status).toBe(200);
      expect(body).toEqual({
        capacityReservation: {
          id: CAPACITY_ID,
          name: 'orders-capacity',
          arn: `arn:aws:rds:us-east-1:${ACCOUNT}:db-capacity-reservation:${CAPACITY_ID}`,
          state: 'active',
          engine: 'postgres',
          instanceClass: 'db.m5.large',
          licenseModel: null,
          capacityPerZone: 2,
          zones: [{ availabilityZone: 'us-east-1a', availableCapacity: 2 }],
          createdTime: '2026-12-01T00:00:00.000Z',
          startDate: null,
          endDate: null,
          commitmentEndDate: null,
          tags: [{ key: 'team', value: 'orders' }],
        },
      });
    });

    it('should create a reservation without an end date', async () => {
      rdsMock
        .on(CreateDBCapacityReservationCommand)
        .resolves({ DBCapacityReservation: capacityReservation() });

      const { status } = await callRoute(
        routes(),
        '/capacity-reservations',
        'POST',
        newReservation,
      );

      expect(status).toBe(201);
      const [call] = rdsMock.commandCalls(CreateDBCapacityReservationCommand);
      expect(call?.args[0].input).toEqual({
        DBCapacityReservationName: 'orders-capacity',
        Engine: 'postgres',
        DBInstanceClass: 'db.m5.large',
        CapacityPerAvailabilityZone: 2,
        AvailabilityZones: ['us-east-1a'],
        EndDate: undefined,
        Tags: [],
      });
    });

    it.each([
      ['a name that starts with dbcr-', { name: 'dbcr-orders' }],
      ['a name with two hyphens in a row', { name: 'orders--capacity' }],
      ['no Availability Zone', { availabilityZones: [] }],
      ['the serverless class', { instanceClass: 'db.serverless' }],
    ])('should refuse %s', async (_case, change) => {
      const { status } = await callRoute(routes(), '/capacity-reservations', 'POST', {
        ...newReservation,
        ...change,
      });

      expect(status).toBe(400);
      expect(rdsMock.calls()).toHaveLength(0);
    });

    describe('modify', () => {
      beforeEach(() => {
        rdsMock
          .on(ModifyDBCapacityReservationCommand)
          .resolves({ DBCapacityReservation: capacityReservation({ State: 'pending' }) });
      });

      function sentChange() {
        return rdsMock.commandCalls(ModifyDBCapacityReservationCommand)[0]?.args[0].input;
      }

      it('should send only the capacity when only the capacity changes', async () => {
        await callRoute(routes(), CAPACITY_PATH, 'PATCH', { capacityPerZone: 4 });

        expect(sentChange()).toEqual({
          DBCapacityReservationIdentifier: CAPACITY_ID,
          CapacityPerAvailabilityZone: 4,
        });
      });

      it('should send the end date together with its type', async () => {
        await callRoute(routes(), CAPACITY_PATH, 'PATCH', { endDate: '2027-01-31T10:00:00Z' });

        expect(sentChange()).toEqual({
          DBCapacityReservationIdentifier: CAPACITY_ID,
          EndDateType: 'limited',
          EndDate: new Date('2027-01-31T10:00:00Z'),
        });
      });

      it('should take the end date away for null', async () => {
        await callRoute(routes(), CAPACITY_PATH, 'PATCH', { endDate: null });

        expect(sentChange()).toEqual({
          DBCapacityReservationIdentifier: CAPACITY_ID,
          EndDateType: 'unlimited',
        });
      });

      it('should refuse a change that names nothing', async () => {
        const { status } = await callRoute(routes(), CAPACITY_PATH, 'PATCH', {});

        expect(status).toBe(400);
      });

      it('should answer 409 for a reservation that is not active', async () => {
        rdsMock
          .on(ModifyDBCapacityReservationCommand)
          .rejects(rdsFault('InvalidDBCapacityReservationStateFault', 400));

        const { status } = await callRoute(routes(), CAPACITY_PATH, 'PATCH', {
          capacityPerZone: 4,
        });

        expect(status).toBe(409);
      });
    });

    it('should cancel a reservation', async () => {
      rdsMock.on(CancelDBCapacityReservationCommand).resolves({});

      const { status } = await callRoute(routes(), `${CAPACITY_PATH}/cancel`, 'POST');

      expect(status).toBe(204);
    });

    it('should answer 409 for a reservation that is already cancelled', async () => {
      rdsMock
        .on(CancelDBCapacityReservationCommand)
        .rejects(rdsFault('InvalidDBCapacityReservationStateFault', 400));

      const { status } = await callRoute(routes(), `${CAPACITY_PATH}/cancel`, 'POST');

      expect(status).toBe(409);
    });
  });
});
