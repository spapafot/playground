import {
  DisableEbsEncryptionByDefaultCommand,
  DisableSnapshotBlockPublicAccessCommand,
  EC2Client,
  EnableEbsEncryptionByDefaultCommand,
  EnableImageBlockPublicAccessCommand,
  EnableSnapshotBlockPublicAccessCommand,
  GetDefaultCreditSpecificationCommand,
  GetEbsEncryptionByDefaultCommand,
  GetImageBlockPublicAccessStateCommand,
  GetInstanceMetadataDefaultsCommand,
  GetSnapshotBlockPublicAccessStateCommand,
  ModifyDefaultCreditSpecificationCommand,
  ModifyInstanceMetadataDefaultsCommand,
} from '@aws-sdk/client-ec2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoutes, createTestContext } from '../ec2-test-context.js';
import { createSettingsRoutes } from './routes.js';

const ec2Mock = mockClient(EC2Client);
const routes = createSettingsRoutes(createTestContext());

beforeEach(() => {
  ec2Mock.reset();
});

describe('EC2 settings routes', () => {
  describe('GET /data-protection', () => {
    it('should combine the four account settings, with null for no preference', async () => {
      // Arrange
      ec2Mock.on(GetEbsEncryptionByDefaultCommand).resolves({ EbsEncryptionByDefault: true });
      ec2Mock
        .on(GetImageBlockPublicAccessStateCommand)
        .resolves({ ImageBlockPublicAccessState: 'block-new-sharing' });
      ec2Mock.on(GetSnapshotBlockPublicAccessStateCommand).resolves({ State: 'unblocked' });
      ec2Mock.on(GetInstanceMetadataDefaultsCommand).resolves({
        AccountLevel: { HttpTokens: 'required', HttpPutResponseHopLimit: 2 },
      });

      // Act
      const response = await callRoutes(routes, '/data-protection');

      // Assert
      expect(response.body).toEqual({
        dataProtection: {
          ebsEncryptionByDefault: true,
          imageBlockPublicAccessState: 'block-new-sharing',
          snapshotBlockPublicAccessState: 'unblocked',
          instanceMetadataDefaults: {
            httpEndpoint: null,
            httpTokens: 'required',
            httpTokensEnforced: null,
            httpPutResponseHopLimit: 2,
            instanceMetadataTags: null,
          },
        },
      });
    });
  });

  describe('PUT /ebs-encryption', () => {
    it('should enable or disable encryption by default', async () => {
      // Arrange
      ec2Mock.on(EnableEbsEncryptionByDefaultCommand).resolves({});
      ec2Mock.on(DisableEbsEncryptionByDefaultCommand).resolves({});

      // Act
      const enabled = await callRoutes(routes, '/ebs-encryption', 'PUT', { enabled: true });
      const disabled = await callRoutes(routes, '/ebs-encryption', 'PUT', { enabled: false });

      // Assert
      expect([enabled.status, disabled.status]).toEqual([204, 204]);
      expect(ec2Mock.commandCalls(EnableEbsEncryptionByDefaultCommand)).toHaveLength(1);
      expect(ec2Mock.commandCalls(DisableEbsEncryptionByDefaultCommand)).toHaveLength(1);
    });
  });

  describe('block public access', () => {
    it('should block new public sharing of AMIs', async () => {
      // Arrange
      ec2Mock.on(EnableImageBlockPublicAccessCommand).resolves({});

      // Act
      await callRoutes(routes, '/image-block-public-access', 'PUT', { blocked: true });

      // Assert
      expect(ec2Mock.commandCalls(EnableImageBlockPublicAccessCommand)[0]?.args[0].input).toEqual({
        ImageBlockPublicAccessState: 'block-new-sharing',
      });
    });

    it('should set the snapshot state, and disable it for unblocked', async () => {
      // Arrange
      ec2Mock.on(EnableSnapshotBlockPublicAccessCommand).resolves({});
      ec2Mock.on(DisableSnapshotBlockPublicAccessCommand).resolves({});

      // Act
      await callRoutes(routes, '/snapshot-block-public-access', 'PUT', {
        state: 'block-all-sharing',
      });
      await callRoutes(routes, '/snapshot-block-public-access', 'PUT', { state: 'unblocked' });

      // Assert
      expect(
        ec2Mock.commandCalls(EnableSnapshotBlockPublicAccessCommand)[0]?.args[0].input,
      ).toEqual({ State: 'block-all-sharing' });
      expect(ec2Mock.commandCalls(DisableSnapshotBlockPublicAccessCommand)).toHaveLength(1);
    });
  });

  describe('PUT /instance-metadata-defaults', () => {
    it('should send no-preference and -1 for the values left without a preference', async () => {
      // Arrange
      ec2Mock.on(ModifyInstanceMetadataDefaultsCommand).resolves({ Return: true });

      // Act
      const response = await callRoutes(routes, '/instance-metadata-defaults', 'PUT', {
        httpEndpoint: 'enabled',
        httpTokens: null,
        httpTokensEnforced: null,
        httpPutResponseHopLimit: null,
        instanceMetadataTags: 'disabled',
      });

      // Assert
      expect(response.status).toBe(204);
      expect(ec2Mock.commandCalls(ModifyInstanceMetadataDefaultsCommand)[0]?.args[0].input).toEqual(
        {
          HttpEndpoint: 'enabled',
          HttpTokens: 'no-preference',
          HttpTokensEnforced: 'no-preference',
          HttpPutResponseHopLimit: -1,
          InstanceMetadataTags: 'disabled',
        },
      );
    });

    it('should reject a hop limit outside 1 to 64', async () => {
      // Act
      const response = await callRoutes(routes, '/instance-metadata-defaults', 'PUT', {
        httpEndpoint: null,
        httpTokens: null,
        httpTokensEnforced: null,
        httpPutResponseHopLimit: 65,
        instanceMetadataTags: null,
      });

      // Assert
      expect(response.status).toBe(400);
    });
  });

  describe('default credit specification', () => {
    it('should list the four burstable families', async () => {
      // Arrange
      ec2Mock.on(GetDefaultCreditSpecificationCommand).callsFake((input) => ({
        InstanceFamilyCreditSpecification: {
          InstanceFamily: input.InstanceFamily,
          CpuCredits: input.InstanceFamily === 't2' ? 'standard' : 'unlimited',
        },
      }));

      // Act
      const response = await callRoutes(routes, '/credit-specifications');

      // Assert
      expect(response.body).toEqual({
        creditSpecifications: [
          { instanceFamily: 't2', cpuCredits: 'standard' },
          { instanceFamily: 't3', cpuCredits: 'unlimited' },
          { instanceFamily: 't3a', cpuCredits: 'unlimited' },
          { instanceFamily: 't4g', cpuCredits: 'unlimited' },
        ],
      });
    });

    it('should change one family', async () => {
      // Arrange
      ec2Mock.on(ModifyDefaultCreditSpecificationCommand).resolves({});

      // Act
      const response = await callRoutes(routes, '/credit-specifications/t3', 'PUT', {
        cpuCredits: 'standard',
      });

      // Assert
      expect(response.status).toBe(204);
      expect(
        ec2Mock.commandCalls(ModifyDefaultCreditSpecificationCommand)[0]?.args[0].input,
      ).toEqual({ InstanceFamily: 't3', CpuCredits: 'standard' });
    });
  });
});
