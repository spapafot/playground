import {
  DisableAllowedImagesSettingsCommand,
  DisableEbsEncryptionByDefaultCommand,
  DisableSnapshotBlockPublicAccessCommand,
  EC2Client,
  EnableAllowedImagesSettingsCommand,
  EnableEbsEncryptionByDefaultCommand,
  EnableImageBlockPublicAccessCommand,
  EnableSnapshotBlockPublicAccessCommand,
  GetAllowedImagesSettingsCommand,
  GetDefaultCreditSpecificationCommand,
  GetEbsEncryptionByDefaultCommand,
  GetImageBlockPublicAccessStateCommand,
  GetInstanceMetadataDefaultsCommand,
  GetManagedResourceVisibilityCommand,
  GetSnapshotBlockPublicAccessStateCommand,
  ModifyDefaultCreditSpecificationCommand,
  ModifyInstanceMetadataDefaultsCommand,
  ModifyManagedResourceVisibilityCommand,
  ReplaceImageCriteriaInAllowedImagesSettingsCommand,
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

  it('should leave out the metadata defaults that did not change', async () => {
    // Arrange
    ec2Mock.on(ModifyInstanceMetadataDefaultsCommand).resolves({ Return: true });

    // Act
    await callRoutes(routes, '/instance-metadata-defaults', 'PUT', {
      httpPutResponseHopLimit: null,
    });

    // Assert
    expect(ec2Mock.commandCalls(ModifyInstanceMetadataDefaultsCommand)[0]?.args[0].input).toEqual({
      HttpPutResponseHopLimit: -1,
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

  describe('/allowed-images', () => {
    it('should answer the state and the criteria as EC2 writes them', async () => {
      // Arrange
      ec2Mock
        .on(GetAllowedImagesSettingsCommand)
        .resolves({ State: 'audit-mode', ImageCriteria: [{ ImageProviders: ['amazon'] }] });

      // Act
      const response = await callRoutes(routes, '/allowed-images');

      // Assert
      expect(response).toEqual({
        status: 200,
        body: {
          allowedImages: {
            state: 'audit-mode',
            imageCriteria: [{ ImageProviders: ['amazon'] }],
          },
        },
      });
    });

    it('should replace the criteria before it enables the setting', async () => {
      // Arrange
      ec2Mock.on(GetAllowedImagesSettingsCommand).resolves({ State: 'disabled' });
      ec2Mock.on(ReplaceImageCriteriaInAllowedImagesSettingsCommand).resolves({});
      ec2Mock.on(EnableAllowedImagesSettingsCommand).resolves({});
      const imageCriteria = [
        { ImageNames: ['al2023-*'], CreationDateCondition: { MaximumDaysSinceCreated: 300 } },
      ];

      // Act
      const response = await callRoutes(routes, '/allowed-images', 'PUT', {
        loaded: { state: 'disabled', imageCriteria: [] },
        state: 'enabled',
        imageCriteria,
      });

      // Assert
      expect(response.status).toBe(204);
      expect(ec2Mock.calls().map((call) => call.args[0].input)).toEqual([
        {},
        { ImageCriteria: imageCriteria },
        { AllowedImagesSettingsState: 'enabled' },
      ]);
    });

    it('should refuse a save when the settings changed after the page loaded', async () => {
      // Arrange
      ec2Mock.on(GetAllowedImagesSettingsCommand).resolves({
        State: 'enabled',
        ImageCriteria: [{ ImageProviders: ['amazon'] }, { ImageProviders: ['aws-marketplace'] }],
      });

      // Act
      const response = await callRoutes(routes, '/allowed-images', 'PUT', {
        loaded: { state: 'enabled', imageCriteria: [{ ImageProviders: ['amazon'] }] },
        state: 'enabled',
        imageCriteria: [{ ImageProviders: ['none'] }],
      });

      // Assert
      expect(response).toEqual({
        status: 409,
        body: {
          error: {
            code: 'ChangedSinceOpened',
            message:
              'The Allowed AMIs settings changed since you opened this page. Nothing was saved. Open the page again to see the current state.',
          },
        },
      });
      expect(ec2Mock.commandCalls(ReplaceImageCriteriaInAllowedImagesSettingsCommand)).toEqual([]);
    });

    it('should put the criteria back when EC2 refuses the state', async () => {
      // Arrange
      const before = [{ ImageProviders: ['amazon'] }];
      ec2Mock
        .on(GetAllowedImagesSettingsCommand)
        .resolves({ State: 'disabled', ImageCriteria: before });
      ec2Mock.on(ReplaceImageCriteriaInAllowedImagesSettingsCommand).resolves({});
      ec2Mock.on(EnableAllowedImagesSettingsCommand).rejects(new Error('refused'));

      // Act
      const response = await callRoutes(routes, '/allowed-images', 'PUT', {
        loaded: { state: 'disabled', imageCriteria: before },
        state: 'enabled',
        imageCriteria: [{ ImageProviders: ['none'] }],
      });

      // Assert
      expect(response.status).toBe(500);
      expect(
        ec2Mock
          .commandCalls(ReplaceImageCriteriaInAllowedImagesSettingsCommand)
          .map((call) => call.args[0].input.ImageCriteria),
      ).toEqual([[{ ImageProviders: ['none'] }], before]);
    });

    it('should disable the setting and keep the criteria', async () => {
      // Arrange
      ec2Mock.on(GetAllowedImagesSettingsCommand).resolves({ State: 'enabled' });
      ec2Mock.on(ReplaceImageCriteriaInAllowedImagesSettingsCommand).resolves({});
      ec2Mock.on(DisableAllowedImagesSettingsCommand).resolves({});

      // Act
      const response = await callRoutes(routes, '/allowed-images', 'PUT', {
        loaded: { state: 'enabled', imageCriteria: [] },
        state: 'disabled',
        imageCriteria: [{ ImageProviders: ['none'] }],
      });

      // Assert
      expect(response.status).toBe(204);
      expect(ec2Mock.commandCalls(DisableAllowedImagesSettingsCommand)).toHaveLength(1);
      expect(ec2Mock.commandCalls(EnableAllowedImagesSettingsCommand)).toHaveLength(0);
    });

    it.each([
      ['an empty criterion', [{}], 'Each criterion needs at least one condition'],
      ['an unknown condition', [{ ImageOwners: ['amazon'] }], 'EC2 has no condition "ImageOwners"'],
      [
        'a condition without values',
        [{ ImageProviders: ['amazon'], ImageNames: [] }],
        'Enter at least one value, or leave the condition out',
      ],
      [
        'an empty watermark',
        [{ ImageWatermarks: [{}] }],
        'Enter at least one value, or leave the condition out',
      ],
      [
        'a negative age',
        [{ CreationDateCondition: { MaximumDaysSinceCreated: -1 } }],
        'imageCriteria.0.CreationDateCondition.MaximumDaysSinceCreated',
      ],
    ])('should refuse %s', async (_name, imageCriteria, message) => {
      // Act
      const response = await callRoutes(routes, '/allowed-images', 'PUT', {
        loaded: { state: 'disabled', imageCriteria: [] },
        state: 'enabled',
        imageCriteria,
      });

      // Assert
      expect(response.status).toBe(400);
      expect(JSON.stringify(response.body)).toContain(JSON.stringify(message).slice(1, -1));
      expect(ec2Mock.calls()).toHaveLength(0);
    });
  });

  describe('/managed-resource-visibility', () => {
    it('should answer and change the default visibility', async () => {
      // Arrange
      ec2Mock
        .on(GetManagedResourceVisibilityCommand)
        .resolves({ Visibility: { DefaultVisibility: 'hidden' } });
      ec2Mock.on(ModifyManagedResourceVisibilityCommand).resolves({});

      // Act
      const current = await callRoutes(routes, '/managed-resource-visibility');
      const changed = await callRoutes(routes, '/managed-resource-visibility', 'PUT', {
        defaultVisibility: 'visible',
      });

      // Assert
      expect(current.body).toEqual({ managedResourceVisibility: { defaultVisibility: 'hidden' } });
      expect(changed.status).toBe(204);
      expect(
        ec2Mock.commandCalls(ModifyManagedResourceVisibilityCommand)[0]?.args[0].input,
      ).toEqual({ DefaultVisibility: 'visible' });
    });
  });
});
