import {
  CancelCapacityReservationCommand,
  CreateCapacityReservationBySplittingCommand,
  CreateCapacityReservationCancellationQuoteCommand,
  CreateCapacityReservationCommand,
  CreateInterruptibleCapacityReservationAllocationCommand,
  CreateTagsCommand,
  DescribeCapacityBlockOfferingsCommand,
  DescribeCapacityReservationsCommand,
  DescribeInstancesCommand,
  EC2Client,
  ModifyCapacityReservationCommand,
  MoveCapacityReservationInstancesCommand,
  PurchaseCapacityBlockCommand,
  UpdateInterruptibleCapacityReservationAllocationCommand,
} from '@aws-sdk/client-ec2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoutes, createTestContext } from '../ec2-test-context.js';
import { createCapacityReservationsRoutes } from './routes.js';

const ec2Mock = mockClient(EC2Client);
const routes = createCapacityReservationsRoutes(createTestContext());

const RESERVATION_ID = 'cr-0000000000000000a';
const OTHER_ID = 'cr-0000000000000000b';
const START = new Date('2027-01-12T12:00:00.000Z');
const COMMITMENT_END = new Date('2027-01-26T12:00:00.000Z');

const RESERVATION = {
  CapacityReservationId: RESERVATION_ID,
  InstanceType: 't3.micro',
  InstancePlatform: 'Linux/UNIX' as const,
  AvailabilityZone: 'us-east-1a',
  Tenancy: 'default' as const,
  TotalInstanceCount: 2,
  AvailableInstanceCount: 1,
  State: 'active' as const,
  InstanceMatchCriteria: 'open' as const,
  EndDateType: 'unlimited' as const,
  ReservationType: 'default' as const,
  Tags: [{ Key: 'Name', Value: 'web' }],
};
const CREATE_INPUT = {
  instanceType: 't3.micro',
  platform: 'Linux/UNIX',
  availabilityZone: 'us-east-1a',
  tenancy: 'default',
  instanceCount: 2,
  instanceMatchCriteria: 'targeted',
};

beforeEach(() => {
  ec2Mock.reset();
});

describe('EC2 capacity reservations routes', () => {
  it('should list every page of the reservations', async () => {
    // Arrange
    ec2Mock
      .on(DescribeCapacityReservationsCommand)
      .resolvesOnce({ CapacityReservations: [RESERVATION], NextToken: 'next' })
      .resolvesOnce({
        CapacityReservations: [
          {
            CapacityReservationId: OTHER_ID,
            ReservationType: 'capacity-block',
            CapacityBlockId: 'cb-0000000000000000c',
            CommitmentInfo: { CommittedInstanceCount: 4, CommitmentEndDate: COMMITMENT_END },
          },
        ],
      });

    // Act
    const { body } = await callRoutes(routes, '/');

    // Assert
    expect(body).toMatchObject({
      capacityReservations: [
        {
          capacityReservationId: RESERVATION_ID,
          name: 'web',
          totalInstanceCount: 2,
          availableInstanceCount: 1,
          commitment: null,
        },
        {
          capacityReservationId: OTHER_ID,
          reservationType: 'capacity-block',
          capacityBlockId: 'cb-0000000000000000c',
          commitment: { instanceCount: 4, endDate: COMMITMENT_END.toISOString() },
        },
      ],
    });
  });

  it('should give a reservation with the instances that use it, without terminated ones', async () => {
    // Arrange
    ec2Mock.on(DescribeCapacityReservationsCommand).resolves({
      CapacityReservations: [RESERVATION],
    });
    ec2Mock.on(DescribeInstancesCommand).resolves({
      Reservations: [
        {
          Instances: [
            { InstanceId: 'i-0a', State: { Name: 'running' } },
            { InstanceId: 'i-0b', State: { Name: 'terminated' } },
          ],
        },
      ],
    });

    // Act
    const { body } = await callRoutes(routes, `/${RESERVATION_ID}`);

    // Assert
    expect(body).toMatchObject({
      capacityReservation: {
        capacityReservationId: RESERVATION_ID,
        instances: [{ instanceId: 'i-0a', state: 'running' }],
      },
    });
    expect(ec2Mock.commandCalls(DescribeInstancesCommand)[0]?.args[0].input.Filters).toEqual([
      { Name: 'capacity-reservation-id', Values: [RESERVATION_ID] },
    ]);
  });

  it('should answer 404 for a reservation that does not exist', async () => {
    // Arrange
    ec2Mock.on(DescribeInstancesCommand).resolves({});
    ec2Mock.on(DescribeCapacityReservationsCommand).resolves({ CapacityReservations: [] });

    // Act
    const { status } = await callRoutes(routes, `/${RESERVATION_ID}`);

    // Assert
    expect(status).toBe(404);
  });

  it('should start at once and end by hand unless the request has dates', async () => {
    // Arrange
    ec2Mock.on(CreateCapacityReservationCommand).resolves({ CapacityReservation: RESERVATION });

    // Act
    const { status, body } = await callRoutes(routes, '/', 'POST', CREATE_INPUT);

    // Assert
    expect(status).toBe(201);
    expect(body).toEqual({ capacityReservation: { capacityReservationId: RESERVATION_ID } });
    expect(ec2Mock.commandCalls(CreateCapacityReservationCommand)[0]?.args[0].input).toEqual({
      InstanceType: 't3.micro',
      InstancePlatform: 'Linux/UNIX',
      AvailabilityZone: 'us-east-1a',
      Tenancy: 'default',
      InstanceCount: 2,
      InstanceMatchCriteria: 'targeted',
      EndDateType: 'unlimited',
      TagSpecifications: undefined,
    });
  });

  it('should send the commitment in seconds with a future start date', async () => {
    // Arrange
    ec2Mock.on(CreateCapacityReservationCommand).resolves({ CapacityReservation: RESERVATION });

    // Act
    await callRoutes(routes, '/', 'POST', {
      ...CREATE_INPUT,
      startDate: START.toISOString(),
      commitmentDays: 14,
      endDate: COMMITMENT_END.toISOString(),
    });

    // Assert
    expect(ec2Mock.commandCalls(CreateCapacityReservationCommand)[0]?.args[0].input).toMatchObject({
      StartDate: START,
      CommitmentDuration: 1_209_600,
      DeliveryPreference: 'incremental',
      EndDateType: 'limited',
      EndDate: COMMITMENT_END,
    });
  });

  it('should refuse a start date without a commitment', async () => {
    // Act
    const { status } = await callRoutes(routes, '/', 'POST', {
      ...CREATE_INPUT,
      startDate: START.toISOString(),
    });

    // Assert
    expect(status).toBe(400);
    expect(ec2Mock.calls()).toHaveLength(0);
  });

  it('should leave the end alone unless it is changed, and remove it with null', async () => {
    // Arrange
    ec2Mock.on(ModifyCapacityReservationCommand).resolves({});

    // Act
    await callRoutes(routes, `/${RESERVATION_ID}`, 'PATCH', { instanceCount: 3 });
    await callRoutes(routes, `/${RESERVATION_ID}`, 'PATCH', { endDate: null });

    // Assert
    const inputs = ec2Mock
      .commandCalls(ModifyCapacityReservationCommand)
      .map((call) => call.args[0].input);
    expect(inputs[0]).toEqual({ CapacityReservationId: RESERVATION_ID, InstanceCount: 3 });
    expect(inputs[1]).toEqual({
      CapacityReservationId: RESERVATION_ID,
      EndDateType: 'unlimited',
    });
  });

  it('should split capacity into a new reservation and move capacity to another one', async () => {
    // Arrange
    ec2Mock.on(CreateCapacityReservationBySplittingCommand).resolves({
      DestinationCapacityReservation: { CapacityReservationId: OTHER_ID },
    });
    ec2Mock.on(MoveCapacityReservationInstancesCommand).resolves({});

    // Act
    const split = await callRoutes(routes, `/${RESERVATION_ID}/split`, 'POST', {
      instanceCount: 1,
      tags: [{ key: 'Name', value: 'batch' }],
    });
    const move = await callRoutes(routes, `/${RESERVATION_ID}/move`, 'POST', {
      destinationId: OTHER_ID,
      instanceCount: 1,
    });

    // Assert
    expect(split).toEqual({
      status: 201,
      body: { capacityReservation: { capacityReservationId: OTHER_ID } },
    });
    expect(move.status).toBe(204);
    expect(ec2Mock.commandCalls(MoveCapacityReservationInstancesCommand)[0]?.args[0].input).toEqual(
      {
        SourceCapacityReservationId: RESERVATION_ID,
        DestinationCapacityReservationId: OTHER_ID,
        InstanceCount: 1,
      },
    );
  });

  it('should create an interruptible allocation first and update it after that', async () => {
    // Arrange
    const allocation = (Status: 'active' | 'canceled') => ({
      CapacityReservations: [
        {
          ...RESERVATION,
          InterruptibleCapacityAllocation: {
            Status,
            InstanceCount: 1,
            TargetInstanceCount: 1,
            InterruptibleCapacityReservationId: OTHER_ID,
          },
        },
      ],
    });
    ec2Mock
      .on(DescribeCapacityReservationsCommand)
      .resolvesOnce(allocation('canceled'))
      .resolvesOnce(allocation('active'));
    ec2Mock.on(CreateInterruptibleCapacityReservationAllocationCommand).resolves({});
    ec2Mock.on(UpdateInterruptibleCapacityReservationAllocationCommand).resolves({});
    const path = `/${RESERVATION_ID}/interruptible-capacity`;

    // Act
    await callRoutes(routes, path, 'PUT', { instanceCount: 1 });
    await callRoutes(routes, path, 'PUT', { instanceCount: 0 });

    // Assert
    const created = ec2Mock.commandCalls(CreateInterruptibleCapacityReservationAllocationCommand);
    const updated = ec2Mock.commandCalls(UpdateInterruptibleCapacityReservationAllocationCommand);
    expect(created.map((call) => call.args[0].input)).toEqual([
      { CapacityReservationId: RESERVATION_ID, InstanceCount: 1 },
    ]);
    expect(updated.map((call) => call.args[0].input)).toEqual([
      { CapacityReservationId: RESERVATION_ID, TargetInstanceCount: 0 },
    ]);
  });

  it('should accept the charges of a quote only when the cancel names it', async () => {
    // Arrange
    ec2Mock.on(CancelCapacityReservationCommand).resolves({ Return: true });
    ec2Mock.on(CreateCapacityReservationCancellationQuoteCommand).resolves({
      CapacityReservationCancellationQuote: {
        CapacityReservationCancellationQuoteId: 'crcq-0000000000000000d',
        CancellationTerms: [
          {
            CancellationType: 'commitment-wind-down',
            CommittedInstanceCount: 4,
            ChargeCommitmentDurationHours: 336,
            ChargeEndDate: COMMITMENT_END,
          },
        ],
      },
    });

    // Act
    const quote = await callRoutes(routes, `/${RESERVATION_ID}/cancellation-quote`, 'POST');
    await callRoutes(routes, `/${RESERVATION_ID}/cancel`, 'POST', {});
    await callRoutes(routes, `/${RESERVATION_ID}/cancel`, 'POST', {
      quoteId: 'crcq-0000000000000000d',
    });

    // Assert
    expect(quote.body).toEqual({
      quote: {
        quoteId: 'crcq-0000000000000000d',
        expirationTime: null,
        committedInstanceCount: 4,
        chargeHours: 336,
        chargeEndDate: COMMITMENT_END.toISOString(),
      },
    });
    const inputs = ec2Mock
      .commandCalls(CancelCapacityReservationCommand)
      .map((call) => call.args[0].input);
    expect(inputs).toEqual([
      { CapacityReservationId: RESERVATION_ID },
      {
        CapacityReservationId: RESERVATION_ID,
        QuoteId: 'crcq-0000000000000000d',
        ApplyCancellationCharges: 'commitment-wind-down',
      },
    ]);
  });
});

describe('EC2 capacity blocks routes', () => {
  it('should list the ten earliest offerings', async () => {
    // Arrange
    const offering = (day: number) => ({
      CapacityBlockOfferingId: `cbo-${day}`,
      StartDate: new Date(Date.UTC(2027, 0, day)),
    });
    ec2Mock.on(DescribeCapacityBlockOfferingsCommand).resolves({
      CapacityBlockOfferings: Array.from({ length: 12 }, (_, index) => offering(12 - index)),
    });

    // Act
    const { body } = await callRoutes(
      routes,
      '/capacity-block-offerings?instanceType=p5.48xlarge&instanceCount=1&durationHours=24',
    );

    // Assert
    const { offerings } = body as { offerings: Array<{ offeringId: string }> };
    expect(offerings).toHaveLength(10);
    expect(offerings[0]?.offeringId).toBe('cbo-1');
    expect(offerings[9]?.offeringId).toBe('cbo-10');
  });

  it('should tag the reservation of a purchased block too', async () => {
    // Arrange
    ec2Mock.on(PurchaseCapacityBlockCommand).resolves({ CapacityReservation: RESERVATION });
    ec2Mock.on(CreateTagsCommand).resolves({});

    // Act
    const { status } = await callRoutes(routes, '/capacity-blocks', 'POST', {
      offeringId: 'cbo-1',
      platform: 'Linux/UNIX',
      tags: [{ key: 'Name', value: 'training' }],
    });

    // Assert
    expect(status).toBe(201);
    expect(ec2Mock.commandCalls(PurchaseCapacityBlockCommand)[0]?.args[0].input).toMatchObject({
      CapacityBlockOfferingId: 'cbo-1',
      TagSpecifications: [{ ResourceType: 'capacity-block' }],
    });
    expect(ec2Mock.commandCalls(CreateTagsCommand)[0]?.args[0].input).toEqual({
      Resources: [RESERVATION_ID],
      Tags: [{ Key: 'Name', Value: 'training' }],
    });
  });

  it('should say that the block was purchased when only its tags fail', async () => {
    // Arrange
    ec2Mock.on(PurchaseCapacityBlockCommand).resolves({ CapacityReservation: RESERVATION });
    ec2Mock.on(CreateTagsCommand).rejects(new Error('No connection.'));

    // Act
    const purchase = callRoutes(routes, '/capacity-blocks', 'POST', {
      offeringId: 'cbo-1',
      platform: 'Linux/UNIX',
      tags: [{ key: 'Name', value: 'training' }],
    });

    // Assert
    const { body } = await purchase;
    expect(JSON.stringify(body)).toContain(
      `The Capacity Block was purchased as ${RESERVATION_ID}, but its tags were not saved. No connection.`,
    );
  });
});
