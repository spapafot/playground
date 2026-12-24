import {
  CancelCapacityReservationCommand,
  DescribeImagesCommand,
  EC2Client,
  RunInstancesCommand,
  TerminateInstancesCommand,
} from '@aws-sdk/client-ec2';
import { afterAll, expect, it } from 'vitest';
import { loadConfig } from '../../../config.js';
import { ClientFactory } from '../../../emulator/client-factory.js';
import { EmulatorConnection } from '../../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { CapacityBlockOfferingSummary } from './capacity-blocks-service.js';
import type {
  CancellationQuote,
  CapacityReservationDetail,
} from './capacity-reservations-service.js';

const NAME_PREFIX = 'lc-ec2i-cr';
const DAY_MS = 86_400_000;
const TIMEOUT_MS = 15_000;
const POLL_INTERVAL_MS = 250;

const app = liveApp();
const config = loadConfig();
const getSeedClient = new ClientFactory(config, new EmulatorConnection(config)).provider(
  'ec2-capacity-reservations-live',
  (baseConfig) => new EC2Client(baseConfig),
);
const createdIds = new Set<string>();
const instanceIds: string[] = [];

async function send(path: string, method = 'GET', body?: unknown) {
  const response = await app.request(`/api/ec2/capacity-reservations${path}`, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return { status: response.status, body: text ? (JSON.parse(text) as unknown) : null };
}

async function getReservation(id: string): Promise<CapacityReservationDetail> {
  const { body } = await send(`/${id}`);
  return (body as { capacityReservation: CapacityReservationDetail }).capacityReservation;
}

async function create(overrides: Record<string, unknown> = {}): Promise<string> {
  const { status, body } = await send('', 'POST', {
    instanceType: 't3.micro',
    platform: 'Linux/UNIX',
    availabilityZone: 'us-east-1a',
    tenancy: 'default',
    instanceCount: 3,
    instanceMatchCriteria: 'targeted',
    tags: [{ key: 'Name', value: uniqueName(NAME_PREFIX) }],
    ...overrides,
  });
  expect(status).toBe(201);
  const id = (body as { capacityReservation: { capacityReservationId: string } })
    .capacityReservation.capacityReservationId;
  createdIds.add(id);
  return id;
}

async function waitForState(id: string, state: string): Promise<CapacityReservationDetail> {
  const deadline = Date.now() + TIMEOUT_MS;
  for (;;) {
    const reservation = await getReservation(id);
    if (reservation.state === state || Date.now() > deadline) return reservation;
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
}

afterAll(async () => {
  const client = getSeedClient();
  if (instanceIds.length > 0) {
    await client
      .send(new TerminateInstancesCommand({ InstanceIds: instanceIds }))
      .catch(() => undefined);
  }
  for (const id of createdIds) {
    await client
      .send(new CancelCapacityReservationCommand({ CapacityReservationId: id }))
      .catch(() => undefined);
  }
});

describeLive('EC2 capacity reservations against the emulator', () => {
  it('should create a reservation, change it and cancel it', async () => {
    // Arrange
    const id = await create();
    const endDate = new Date(Date.now() + DAY_MS).toISOString();

    // Act
    const changed = await send(`/${id}`, 'PATCH', {
      instanceCount: 5,
      endDate,
      instanceMatchCriteria: 'open',
    });
    const withEnd = await getReservation(id);
    await send(`/${id}`, 'PATCH', { endDate: null });
    const withoutEnd = await getReservation(id);
    const cancelled = await send(`/${id}/cancel`, 'POST', {});

    // Assert
    expect(changed.status).toBe(204);
    expect(withEnd).toMatchObject({
      totalInstanceCount: 5,
      availableInstanceCount: 5,
      instanceMatchCriteria: 'open',
      endDateType: 'limited',
      endDate,
    });
    expect(withoutEnd).toMatchObject({ endDateType: 'unlimited', endDate: null });
    expect(cancelled.status).toBe(204);
    expect((await waitForState(id, 'cancelled')).state).toBe('cancelled');
  });

  it('should grow a reservation past the 1000 instances of a new one', async () => {
    // Arrange
    const id = await create();
    const { totalInstanceCount } = await getReservation(id);

    // Act
    const grown = await send(`/${id}`, 'PATCH', { instanceCount: totalInstanceCount + 1000 });
    const changed = await getReservation(id);

    // Assert
    expect(grown.status).toBe(204);
    expect(changed.totalInstanceCount).toBe(totalInstanceCount + 1000);
  });

  it('should list the instance that uses the reservation', async () => {
    // Arrange
    const id = await create();
    const { Images } = await getSeedClient().send(
      new DescribeImagesCommand({
        Owners: ['amazon'],
        Filters: [{ Name: 'name', Values: ['al2023-ami-2023*x86_64'] }],
      }),
    );

    // Act
    const launched = await getSeedClient().send(
      new RunInstancesCommand({
        ImageId: Images?.[0]?.ImageId,
        InstanceType: 't3.micro',
        MinCount: 1,
        MaxCount: 1,
        Placement: { AvailabilityZone: 'us-east-1a' },
        CapacityReservationSpecification: {
          CapacityReservationTarget: { CapacityReservationId: id },
        },
      }),
    );
    const instanceId = launched.Instances?.[0]?.InstanceId ?? '';
    instanceIds.push(instanceId);

    // Assert
    const reservation = await getReservation(id);
    expect(reservation.instances.map((instance) => instance.instanceId)).toEqual([instanceId]);
    expect(reservation.availableInstanceCount).toBe(2);
  });

  it('should split a reservation and move capacity back', async () => {
    // Arrange
    const sourceId = await create();

    // Act
    const split = await send(`/${sourceId}/split`, 'POST', { instanceCount: 2 });
    const newId = (split.body as { capacityReservation: { capacityReservationId: string } })
      .capacityReservation.capacityReservationId;
    createdIds.add(newId);
    const move = await send(`/${newId}/move`, 'POST', {
      destinationId: sourceId,
      instanceCount: 1,
    });

    // Assert
    expect([split.status, move.status]).toEqual([201, 204]);
    expect((await getReservation(sourceId)).totalInstanceCount).toBe(2);
    expect((await getReservation(newId)).totalInstanceCount).toBe(1);
  });

  it('should lend capacity to an interruptible reservation and take it back', async () => {
    // Arrange
    const id = await create();
    const path = `/${id}/interruptible-capacity`;
    const waitForAllocation = async (isDone: (item: CapacityReservationDetail) => boolean) => {
      const deadline = Date.now() + TIMEOUT_MS;
      for (;;) {
        const reservation = await getReservation(id);
        if (isDone(reservation) || Date.now() > deadline) return reservation;
        await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
      }
    };

    // Act
    const lent = await send(path, 'PUT', { instanceCount: 2 });
    const lending = await waitForAllocation(
      (item) => item.interruptibleAllocation?.status === 'active',
    );
    const lentId = lending.interruptibleAllocation?.capacityReservationId ?? '';
    const interruptible = await getReservation(lentId);
    const reclaimed = await send(path, 'PUT', { instanceCount: 0 });
    const after = await waitForAllocation((item) => item.interruptibleAllocation === null);

    // Assert
    expect([lent.status, reclaimed.status]).toEqual([204, 204]);
    expect(lending).toMatchObject({ totalInstanceCount: 1 });
    expect(interruptible).toMatchObject({ totalInstanceCount: 2, sourceCapacityReservationId: id });
    expect(after).toMatchObject({ totalInstanceCount: 3, interruptibleAllocation: null });
  });

  it('should cancel a future-dated reservation only with a quote', async () => {
    // Arrange
    const id = await create({
      instanceType: 'm5.8xlarge',
      startDate: new Date(Date.now() + 20 * DAY_MS).toISOString(),
      commitmentDays: 14,
    });
    const scheduled = await waitForState(id, 'scheduled');

    // Act
    const refused = await send(`/${id}/cancel`, 'POST', {});
    const { quote } = (await send(`/${id}/cancellation-quote`, 'POST')).body as {
      quote: CancellationQuote;
    };
    const cancelled = await send(`/${id}/cancel`, 'POST', { quoteId: quote.quoteId });

    // Assert
    expect(scheduled).toMatchObject({ state: 'scheduled', commitment: { instanceCount: 3 } });
    expect(refused.status).toBe(400);
    expect(quote).toMatchObject({ committedInstanceCount: 3 });
    expect(cancelled.status).toBe(204);
    expect((await waitForState(id, 'cancelled')).state).toBe('cancelled');
  });

  it('should find Capacity Blocks and purchase one with its tags', async () => {
    // Arrange
    const search = 'instanceType=p5.48xlarge&instanceCount=1&durationHours=48';
    const { offerings } = (await send(`/capacity-block-offerings?${search}`)).body as {
      offerings: CapacityBlockOfferingSummary[];
    };

    // Act
    const purchase = await send('/capacity-blocks', 'POST', {
      offeringId: offerings[0]?.offeringId,
      platform: 'Linux/UNIX',
      tags: [{ key: 'Name', value: 'lc-ec2i-block' }],
    });

    // Assert
    expect(offerings[0]).toMatchObject({ instanceType: 'p5.48xlarge', durationHours: 48 });
    expect(purchase.status).toBe(201);
    const id = (purchase.body as { capacityReservation: { capacityReservationId: string } })
      .capacityReservation.capacityReservationId;
    expect(await waitForState(id, 'scheduled')).toMatchObject({
      name: 'lc-ec2i-block',
      reservationType: 'capacity-block',
      state: 'scheduled',
    });
  });

  it('should answer 404 for a reservation that does not exist', async () => {
    // Act
    const { status } = await send('/cr-0123456789abcdef0');

    // Assert
    expect(status).toBe(404);
  });
});
