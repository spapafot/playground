import {
  DescribeInstanceCreditSpecificationsCommand,
  EC2Client,
  GetPasswordDataCommand,
  ModifyInstanceAttributeCommand,
  ModifyInstanceCapacityReservationAttributesCommand,
  ModifyInstanceCpuOptionsCommand,
  ModifyInstanceCreditSpecificationCommand,
  ModifyInstanceMaintenanceOptionsCommand,
  ModifyInstanceNetworkPerformanceOptionsCommand,
  ModifyInstancePlacementCommand,
  ModifyPrivateDnsNameOptionsCommand,
} from '@aws-sdk/client-ec2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoutes, createTestContext } from '../ec2-test-context.js';
import { createInstanceSettingsRoutes } from './instance-settings-routes.js';
import { describeCpuCredits } from './instance-settings-service.js';

const INSTANCE_ID = 'i-00000000000000015';

const ec2Mock = mockClient(EC2Client);
const context = createTestContext();
const routes = createInstanceSettingsRoutes(context);

function put(setting: string, body: unknown) {
  return callRoutes(routes, `/${INSTANCE_ID}/${setting}`, 'PUT', body);
}

beforeEach(() => ec2Mock.reset());

describe('instance settings routes', () => {
  it('should turn on stop protection', async () => {
    // Arrange
    ec2Mock.on(ModifyInstanceAttributeCommand).resolves({});

    // Act
    const response = await put('stop-protection', { enabled: true });

    // Assert
    expect(response.status).toBe(204);
    expect(ec2Mock.commandCalls(ModifyInstanceAttributeCommand)[0]?.args[0].input).toEqual({
      InstanceId: INSTANCE_ID,
      DisableApiStop: { Value: true },
    });
  });

  describe('credit specification', () => {
    it('should set the CPU credits of the instance', async () => {
      // Arrange
      ec2Mock.on(ModifyInstanceCreditSpecificationCommand).resolves({
        SuccessfulInstanceCreditSpecifications: [{ InstanceId: INSTANCE_ID }],
      });

      // Act
      const response = await put('credit-specification', { cpuCredits: 'standard' });

      // Assert
      expect(response.status).toBe(204);
      expect(
        ec2Mock.commandCalls(ModifyInstanceCreditSpecificationCommand)[0]?.args[0].input,
      ).toEqual({
        InstanceCreditSpecifications: [{ InstanceId: INSTANCE_ID, CpuCredits: 'standard' }],
      });
    });

    it('should answer an error when a 200 answer names the instance as refused', async () => {
      // Arrange
      ec2Mock.on(ModifyInstanceCreditSpecificationCommand).resolves({
        UnsuccessfulInstanceCreditSpecifications: [
          {
            InstanceId: INSTANCE_ID,
            Error: {
              Code: 'InstanceCreditSpecification.NotSupported',
              Message: 'The instance type does not support credit specifications.',
            },
          },
        ],
      });

      // Act
      const response = await put('credit-specification', { cpuCredits: 'unlimited' });

      // Assert
      expect(response).toEqual({
        status: 400,
        body: {
          error: {
            code: 'InstanceCreditSpecification.NotSupported',
            message: 'The instance type does not support credit specifications.',
          },
        },
      });
    });

    it.each(['m5.large', 't1.micro'])('should not ask for the credits of %s', async (type) => {
      // Act
      const cpuCredits = await describeCpuCredits(context.ec2(), INSTANCE_ID, type);

      // Assert
      expect(cpuCredits).toBeNull();
      expect(ec2Mock.commandCalls(DescribeInstanceCreditSpecificationsCommand)).toHaveLength(0);
    });
  });

  it('should answer the encrypted password without its line breaks', async () => {
    // Arrange
    const timestamp = new Date('2026-12-08T10:00:00.000Z');
    ec2Mock.on(GetPasswordDataCommand).resolves({
      InstanceId: INSTANCE_ID,
      PasswordData: '\r\nYWJj\r\nZGVm\r\n',
      Timestamp: timestamp,
    });

    // Act
    const response = await callRoutes(routes, `/${INSTANCE_ID}/password-data`);

    // Assert
    expect(response).toEqual({
      status: 200,
      body: {
        passwordData: { encryptedPassword: 'YWJjZGVm', timestamp: timestamp.toISOString() },
      },
    });
  });

  describe('maintenance options', () => {
    it('should change only the option that was sent', async () => {
      // Arrange
      ec2Mock.on(ModifyInstanceMaintenanceOptionsCommand).resolves({});

      // Act
      const response = await put('maintenance-options', { autoRecovery: 'disabled' });

      // Assert
      expect(response.status).toBe(204);
      expect(
        ec2Mock.commandCalls(ModifyInstanceMaintenanceOptionsCommand)[0]?.args[0].input,
      ).toEqual({ InstanceId: INSTANCE_ID, AutoRecovery: 'disabled', RebootMigration: undefined });
    });

    it('should refuse a request without any option', async () => {
      // Act
      const response = await put('maintenance-options', {});

      // Assert
      expect(response.status).toBe(400);
      expect(ec2Mock.calls()).toHaveLength(0);
    });
  });

  describe('placement', () => {
    it('should take the instance out of its placement group with an empty name', async () => {
      // Arrange
      ec2Mock.on(ModifyInstancePlacementCommand).resolves({ Return: true });

      // Act
      const response = await put('placement', { tenancy: 'default', placementGroupName: null });

      // Assert
      expect(response.status).toBe(204);
      expect(ec2Mock.commandCalls(ModifyInstancePlacementCommand)[0]?.args[0].input).toMatchObject({
        InstanceId: INSTANCE_ID,
        Tenancy: 'default',
        GroupName: '',
      });
    });

    it('should leave the group out when only the tenancy changed, and the reverse', async () => {
      // Arrange
      ec2Mock.on(ModifyInstancePlacementCommand).resolves({ Return: true });

      // Act
      await put('placement', { tenancy: 'dedicated' });
      await put('placement', { placementGroupName: 'parts', partitionNumber: 2 });
      const unchanged = await put('placement', {});

      // Assert
      expect(unchanged.status).toBe(204);
      expect(
        ec2Mock.commandCalls(ModifyInstancePlacementCommand).map((call) => call.args[0].input),
      ).toEqual([
        { InstanceId: INSTANCE_ID, Tenancy: 'dedicated' },
        { InstanceId: INSTANCE_ID, GroupName: 'parts', PartitionNumber: 2 },
      ]);
    });

    it('should refuse a Dedicated Host without the host tenancy', async () => {
      // Act
      const response = await put('placement', {
        tenancy: 'default',
        placementGroupName: null,
        hostId: 'h-0000000000000000a',
      });

      // Assert
      expect(response.status).toBe(400);
      expect(ec2Mock.calls()).toHaveLength(0);
    });
  });

  describe('Capacity Reservation settings', () => {
    it.each([
      [{ preference: 'none' }, { CapacityReservationPreference: 'none' }],
      [
        { capacityReservationId: 'cr-0000000000000000a' },
        { CapacityReservationTarget: { CapacityReservationId: 'cr-0000000000000000a' } },
      ],
    ])('should send %j as the specification', async (body, specification) => {
      // Arrange
      ec2Mock.on(ModifyInstanceCapacityReservationAttributesCommand).resolves({ Return: true });

      // Act
      const response = await put('capacity-reservation', body);

      // Assert
      expect(response.status).toBe(204);
      expect(
        ec2Mock.commandCalls(ModifyInstanceCapacityReservationAttributesCommand)[0]?.args[0].input,
      ).toEqual({ InstanceId: INSTANCE_ID, CapacityReservationSpecification: specification });
    });
  });

  it('should change the DNS records without the hostname type of a running instance', async () => {
    // Arrange
    ec2Mock.on(ModifyPrivateDnsNameOptionsCommand).resolves({ Return: true });

    // Act
    const response = await put('hostname-options', {
      resourceNameDnsARecord: true,
      resourceNameDnsAaaaRecord: false,
    });

    // Assert
    expect(response.status).toBe(204);
    expect(ec2Mock.commandCalls(ModifyPrivateDnsNameOptionsCommand)[0]?.args[0].input).toEqual({
      InstanceId: INSTANCE_ID,
      PrivateDnsHostnameType: undefined,
      EnableResourceNameDnsARecord: true,
      EnableResourceNameDnsAAAARecord: false,
    });
  });

  it('should set the cores and the threads together', async () => {
    // Arrange
    ec2Mock.on(ModifyInstanceCpuOptionsCommand).resolves({});

    // Act
    const response = await put('cpu-options', { coreCount: 2, threadsPerCore: 1 });

    // Assert
    expect(response.status).toBe(204);
    expect(ec2Mock.commandCalls(ModifyInstanceCpuOptionsCommand)[0]?.args[0].input).toEqual({
      InstanceId: INSTANCE_ID,
      CoreCount: 2,
      ThreadsPerCore: 1,
    });
  });

  it('should refuse CPU options without the threads per core', async () => {
    // Act
    const response = await put('cpu-options', { coreCount: 2 });

    // Assert
    expect(response.status).toBe(400);
    expect(ec2Mock.calls()).toHaveLength(0);
  });

  it('should set the bandwidth weighting', async () => {
    // Arrange
    ec2Mock.on(ModifyInstanceNetworkPerformanceOptionsCommand).resolves({});

    // Act
    const response = await put('bandwidth', { bandwidthWeighting: 'vpc-1' });

    // Assert
    expect(response.status).toBe(204);
    expect(
      ec2Mock.commandCalls(ModifyInstanceNetworkPerformanceOptionsCommand)[0]?.args[0].input,
    ).toEqual({ InstanceId: INSTANCE_ID, BandwidthWeighting: 'vpc-1' });
  });
});
