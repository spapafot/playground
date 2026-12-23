import { describe, expect, it } from 'vitest';

import { createInstanceDetail } from '../instances/instances-test-data';
import { image, windowsImage } from '../volumes/ebs-test-data';
import {
  createLaunchDraft,
  draftFromInstance,
  draftFromTemplateData,
  keptTemplateSettings,
  nextLaunchWizardName,
  removedSettings,
  settingsOverrides,
  toLaunchSettings,
  toWizardSecurityGroup,
  validateLaunchDraft,
  withName,
} from './launch-draft';
import { decodeBase64, encodeBase64 } from './user-data';
import { newInterface } from './launch-interfaces';
import { emptyTemplateData } from './launch-test-data';

const SUBNET_ID = 'subnet-00000000000000007';
const GROUP_ID = 'sg-0000000000000000d';

describe('launch-draft', () => {
  describe('toLaunchSettings', () => {
    it('should send the launch defaults: type, root volume and metadata options', () => {
      // Arrange
      const draft = createLaunchDraft('launch', image());

      // Act
      const settings = toLaunchSettings(draft);

      // Assert
      expect(settings).toEqual({
        imageId: 'ami-0000000000000004c',
        instanceType: 't3.micro',
        rootVolume: {
          deviceName: '/dev/xvda',
          sizeGiB: 8,
          volumeType: 'gp3',
          iops: 3000,
          throughput: 125,
          encrypted: false,
          deleteOnTermination: true,
        },
        shutdownBehavior: 'stop',
        metadataOptions: {
          httpEndpoint: 'enabled',
          httpTokens: 'required',
          httpPutResponseHopLimit: 2,
        },
      });
    });

    it('should leave out everything a new template does not include', () => {
      // Act
      const settings = toLaunchSettings(createLaunchDraft('template'));

      // Assert
      expect(settings).toEqual({});
    });

    it('should group tags by resource type and encode the user data', () => {
      // Arrange
      const draft = {
        ...createLaunchDraft('template'),
        tags: [
          { key: 'Name', value: 'web', resourceTypes: ['instance' as const, 'volume' as const] },
          { key: 'team', value: 'ops', resourceTypes: ['network-interface' as const] },
        ],
        userData: '#!/bin/bash\necho héllo\n',
        availabilityZone: 'us-east-1b',
      };

      // Act
      const settings = toLaunchSettings(draft);

      // Assert
      expect(settings.tagSpecifications).toEqual([
        { resourceType: 'instance', tags: [{ key: 'Name', value: 'web' }] },
        { resourceType: 'volume', tags: [{ key: 'Name', value: 'web' }] },
        { resourceType: 'network-interface', tags: [{ key: 'team', value: 'ops' }] },
      ]);
      expect(decodeBase64(settings.userData ?? '')).toBe('#!/bin/bash\necho héllo\n');
      expect(settings.availabilityZone).toBe('us-east-1b');
    });

    it('should send already encoded user data as typed, without line breaks', () => {
      // Arrange
      const draft = {
        ...createLaunchDraft('template'),
        userData: 'IyEvYmluL2Jh\nc2g=',
        userDataEncoded: true,
      };

      // Act
      const settings = toLaunchSettings(draft);

      // Assert
      expect(settings.userData).toBe('IyEvYmluL2Jhc2g=');
    });
  });

  describe('withName', () => {
    it('should add the Name row first and drop it again when emptied', () => {
      // Arrange
      const other = { key: 'team', value: 'ops', resourceTypes: ['instance' as const] };

      // Act
      const named = withName([other], 'web');
      const cleared = withName(named, '');

      // Assert
      expect(named).toEqual([{ key: 'Name', value: 'web', resourceTypes: ['instance'] }, other]);
      expect(cleared).toEqual([other]);
    });
  });

  describe('nextLaunchWizardName', () => {
    it('should take the lowest number that is not taken', () => {
      // Act
      const name = nextLaunchWizardName(['default', 'launch-wizard-1', 'launch-wizard-3']);

      // Assert
      expect(name).toBe('launch-wizard-2');
    });
  });

  describe('toWizardSecurityGroup', () => {
    it('should turn the checked rules into ingress rules with the custom SSH source', () => {
      // Arrange
      const draft = {
        ...createLaunchDraft('launch'),
        wizardRules: {
          allowSsh: true,
          sshSource: 'custom' as const,
          sshCidr: ' 10.0.0.0/8 ',
          allowHttps: false,
          allowHttp: true,
        },
      };

      // Act
      const group = toWizardSecurityGroup(
        draft,
        'launch-wizard-2',
        'vpc-00000000000000001',
        new Date('2026-11-15T10:00:00.000Z'),
      );

      // Assert
      expect(group).toEqual({
        groupName: 'launch-wizard-2',
        description: 'launch-wizard-2 created 2026-11-15T10:00:00.000Z',
        vpcId: 'vpc-00000000000000001',
        ingress: [
          { port: 22, cidr: '10.0.0.0/8' },
          { port: 80, cidr: '0.0.0.0/0' },
        ],
      });
    });
  });

  describe('settingsOverrides and removedSettings', () => {
    it('should keep only the fields that differ from the template', () => {
      // Arrange
      const base = { imageId: 'ami-1', instanceType: 't3.micro', monitoring: true };
      const current = { imageId: 'ami-1', instanceType: 't3.small', keyName: 'deploy' };

      // Act
      const overrides = settingsOverrides(current, base);
      const removed = removedSettings(current, base);

      // Assert
      expect(overrides).toEqual({ instanceType: 't3.small', keyName: 'deploy' });
      expect(removed).toEqual(['monitoring']);
    });

    it('should send every volume when one changes, because the request replaces the list', () => {
      // Arrange
      const rootVolume = { deviceName: '/dev/xvda', sizeGiB: 8 };
      const base = { rootVolume, additionalVolumes: [{ deviceName: '/dev/sdf', sizeGiB: 5 }] };

      // Act
      const resized = settingsOverrides(
        { rootVolume, additionalVolumes: [{ deviceName: '/dev/sdf', sizeGiB: 9 }] },
        base,
      );
      const removed = settingsOverrides({ rootVolume }, base);

      // Assert
      expect(resized).toEqual({
        rootVolume,
        additionalVolumes: [{ deviceName: '/dev/sdf', sizeGiB: 9 }],
      });
      expect(removed).toEqual({ rootVolume });
    });

    it('should send every network setting on the interface of the template', () => {
      // Arrange
      const base = { subnetId: SUBNET_ID, securityGroupIds: [GROUP_ID], primaryInterface: {} };

      // Act
      const changedGroups = settingsOverrides({ ...base, securityGroupIds: ['sg-0b'] }, base);
      const unchanged = settingsOverrides(base, base);
      const placed = settingsOverrides(base, base, true);

      // Assert
      expect(changedGroups).toEqual({ ...base, securityGroupIds: ['sg-0b'] });
      expect(unchanged).toEqual({});
      expect(placed).toEqual(base);
    });

    it('should keep the settings on an interface when the form drops its details', () => {
      // Arrange
      const base = { subnetId: SUBNET_ID, primaryInterface: { description: 'web' } };

      // Act
      const overrides = settingsOverrides({ subnetId: SUBNET_ID }, base);

      // Assert
      expect(overrides).toEqual({ subnetId: SUBNET_ID, primaryInterface: {} });
      expect(keptTemplateSettings({ subnetId: SUBNET_ID }, base)).toEqual([]);
    });

    it('should send only the changed groups when the template has no interface', () => {
      // Act
      const overrides = settingsOverrides(
        { securityGroupIds: ['sg-0b'], subnetId: SUBNET_ID },
        { securityGroupIds: [GROUP_ID], subnetId: SUBNET_ID },
      );

      // Assert
      expect(overrides).toEqual({ securityGroupIds: ['sg-0b'] });
    });

    it('should name what a launch cannot remove from its template', () => {
      // Arrange
      const rootVolume = { deviceName: '/dev/xvda', sizeGiB: 8 };
      const base = {
        userData: 'aGk=',
        spot: {},
        rootVolume,
        additionalVolumes: [{ deviceName: '/dev/sdf', sizeGiB: 5 }],
      };

      // Act
      const kept = keptTemplateSettings({ rootVolume }, base);

      // Assert
      expect(kept).toEqual(['User data', 'Purchasing option']);
    });

    it('should keep the template zone and placement group when the tenancy changes', () => {
      // Arrange
      const base = { availabilityZone: 'us-east-1b', placementGroupName: 'web' };

      // Act
      const overrides = settingsOverrides({ ...base, tenancy: 'dedicated' }, base);

      // Assert
      expect(overrides).toEqual({ ...base, tenancy: 'dedicated' });
    });
  });

  describe('draftFromTemplateData', () => {
    it('should fill the form from a version, with the template groups chosen', () => {
      // Arrange
      const data = emptyTemplateData({
        imageId: 'ami-0000000000000004c',
        instanceType: 't3.small',
        subnetId: SUBNET_ID,
        securityGroupIds: [GROUP_ID],
        blockDevices: [
          {
            deviceName: '/dev/xvda',
            snapshotId: null,
            volumeSizeGiB: 12,
            volumeType: 'io2',
            iops: 4000,
            throughput: null,
            encrypted: true,
            kmsKeyId: null,
            deleteOnTermination: false,
          },
        ],
        tagSpecifications: [
          { resourceType: 'instance', tags: [{ key: 'team', value: 'ops' }] },
          {
            resourceType: 'volume',
            tags: [
              { key: 'team', value: 'ops' },
              { key: 'Name', value: 'x' },
            ],
          },
        ],
        metadataOptions: {
          httpEndpoint: 'enabled',
          httpTokens: 'optional',
          httpPutResponseHopLimit: 3,
          httpProtocolIpv6: null,
          instanceMetadataTags: 'enabled',
        },
        userData: encodeBase64('echo hi'),
      });

      // Act
      const draft = draftFromTemplateData(data, 'template', image());

      // Assert
      expect(draft).toMatchObject({
        imageId: 'ami-0000000000000004c',
        instanceType: 't3.small',
        subnetId: SUBNET_ID,
        firewall: 'existing',
        securityGroupIds: [GROUP_ID],
        rootVolume: {
          volumeType: 'io2',
          size: '12',
          iops: '4000',
          encrypted: true,
          deleteOnTermination: false,
        },
        tags: [
          { key: 'Name', value: 'x', resourceTypes: ['volume'] },
          { key: 'team', value: 'ops', resourceTypes: ['instance', 'volume'] },
        ],
        metadataVersion: 'optional',
        metadataHopLimit: '3',
        metadataTags: 'enabled',
        userData: 'echo hi',
        userDataEncoded: false,
        shutdownBehavior: null,
      });
    });

    it('should give a launch the AMI root volume when the template has none', () => {
      // Act
      const draft = draftFromTemplateData(emptyTemplateData(), 'launch', windowsImage());

      // Assert
      expect(draft.rootVolume).toMatchObject({ deviceName: '/dev/sda1', size: '8' });
    });
  });

  describe('an existing primary interface', () => {
    it('should replace the subnet, the groups and the public IP choice', () => {
      // Arrange
      const draft = {
        ...createLaunchDraft('launch', image()),
        subnetId: SUBNET_ID,
        autoAssignPublicIp: true,
        firewall: 'existing' as const,
        interfaces: [{ ...newInterface(true), networkInterfaceId: 'eni-0a' }],
      };

      // Act
      const settings = toLaunchSettings(draft);

      // Assert
      expect(settings.primaryInterface).toEqual({ networkInterfaceId: 'eni-0a' });
      expect(settings).not.toHaveProperty('subnetId');
      expect(settings).not.toHaveProperty('securityGroupIds');
      expect(settings).not.toHaveProperty('associatePublicIpAddress');
      expect(validateLaunchDraft(draft, { mode: 'launch', image: image() })).toEqual({});
    });
  });

  describe('draftFromInstance', () => {
    it('should copy what "Launch more like this" copies and skip AWS tags', () => {
      // Arrange
      const instance = createInstanceDetail({
        monitoring: 'enabled',
        placementGroupName: 'spread-group',
        tenancy: 'dedicated',
        shutdownBehavior: 'terminate',
        terminationProtection: true,
        tags: [
          { key: 'Name', value: 'web' },
          { key: 'aws:autoscaling:groupName', value: 'asg' },
          { key: 'team', value: 'ops' },
        ],
      });

      // Act
      const draft = draftFromInstance(instance, '#!/bin/bash', image());

      // Assert
      expect(draft).toMatchObject({
        imageId: 'ami-0000000000000003c',
        instanceType: 't3.micro',
        keyName: 'my-key',
        vpcId: 'vpc-00000000000000001',
        subnetId: SUBNET_ID,
        firewall: 'existing',
        securityGroupIds: [GROUP_ID],
        monitoring: true,
        placementGroupName: 'spread-group',
        tenancy: 'dedicated',
        shutdownBehavior: 'terminate',
        terminationProtection: true,
        stopProtection: null,
        metadataVersion: 'required',
        metadataTags: 'disabled',
        userData: '#!/bin/bash',
        tags: [
          { key: 'Name', value: 'web', resourceTypes: ['instance'] },
          { key: 'team', value: 'ops', resourceTypes: ['instance'] },
        ],
      });
    });
  });

  describe('validateLaunchDraft', () => {
    it('should name the zones that offer the type when the subnet zone does not', () => {
      // Arrange
      const draft = { ...createLaunchDraft('launch', image()), subnetId: SUBNET_ID };

      // Act
      const errors = validateLaunchDraft(draft, {
        mode: 'launch',
        instanceTypeZones: ['us-east-1a', 'us-east-1b'],
        subnetZone: 'us-east-1c',
        image: image(),
      });

      // Assert
      expect(errors.subnetId).toBe(
        'The instance type t3.micro is not offered in us-east-1c, the zone of this subnet. Choose a subnet in us-east-1a, us-east-1b.',
      );
    });

    it('should check the AMI, groups, SSH source, root size, hop limit and user data', () => {
      // Arrange
      const draft = {
        ...createLaunchDraft('launch', image()),
        imageId: null,
        firewall: 'existing' as const,
        metadataHopLimit: '65',
        userData: 'not base64!',
        userDataEncoded: true,
      };
      draft.rootVolume = { ...draft.rootVolume!, size: '4' };

      // Act
      const errors = validateLaunchDraft(draft, { mode: 'launch', image: image() });

      // Assert
      expect(errors).toEqual({
        imageId: 'Select an AMI.',
        securityGroupIds: 'Select at least one security group.',
        rootVolume: {
          size: "The size must be at least 8 GiB, the size of the AMI's root snapshot.",
        },
        metadataHopLimit: 'Enter a hop limit from 1 to 64.',
        userData: 'The user data is not valid base64.',
      });
    });

    it('should refuse a custom SSH source that is not a CIDR block', () => {
      // Arrange
      const draft = createLaunchDraft('launch', image());
      draft.wizardRules = { ...draft.wizardRules, sshSource: 'custom', sshCidr: '10.0.0.0' };

      // Act
      const errors = validateLaunchDraft(draft, { mode: 'launch' });

      // Assert
      expect(errors.sshCidr).toBe('Enter a valid CIDR block, such as 203.0.113.0/24.');
    });

    it('should refuse a key name missing from the key pairs once they are known', () => {
      // Arrange
      const draft = { ...createLaunchDraft('launch', image()), keyName: 'deleted-key' };

      // Act
      const known = validateLaunchDraft(draft, { mode: 'launch', keyNames: ['deploy'] });
      const loading = validateLaunchDraft(draft, { mode: 'launch', keyNames: null });

      // Assert
      expect(known.keyName).toBe(
        'The key pair deleted-key does not exist. Select a key pair or create a new one.',
      );
      expect(loading.keyName).toBeUndefined();
    });

    it('should require an AMI in a template only with Auto Scaling guidance', () => {
      // Arrange
      const draft = createLaunchDraft('template');

      // Act
      const plain = validateLaunchDraft(draft, { mode: 'template' });
      const guided = validateLaunchDraft(draft, { mode: 'template', autoScalingGuidance: true });

      // Assert
      expect(plain).toEqual({});
      expect(guided).toEqual({ imageId: 'Select an AMI.' });
    });
  });
});
