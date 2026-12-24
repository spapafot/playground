import {
  DeleteLaunchTemplateCommand,
  DeleteSecurityGroupCommand,
  DescribeImagesCommand,
  DescribeSecurityGroupsCommand,
  EC2Client,
} from '@aws-sdk/client-ec2';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { loadConfig } from '../../../config.js';
import { ClientFactory } from '../../../emulator/client-factory.js';
import { EmulatorConnection } from '../../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { VpcSummary } from '../network/network-service.js';
import type {
  LaunchTemplateDetail,
  LaunchTemplateSummary,
  LaunchTemplateVersionSummary,
} from './launch-templates-service.js';

const NAME_PREFIX = 'lc-ec2-launch-lt';
const HTTP_OK = 200;
const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
const HTTP_BAD_REQUEST = 400;
const HTTP_NOT_FOUND = 404;
const HTTP_CONFLICT = 409;
const USER_DATA = Buffer.from('#!/bin/bash\necho template\n').toString('base64');

const app = liveApp();
const config = loadConfig();
const getSeedClient = new ClientFactory(config, new EmulatorConnection(config)).provider(
  'ec2-launch-templates-live',
  (base) => new EC2Client(base),
);
const createdTemplateIds = new Set<string>();
const createdGroupIds = new Set<string>();
let imageId = '';
let defaultVpcId = '';

function send(path: string, method: string, body?: unknown) {
  return app.request(`/api/ec2${path}`, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function createTemplate(body: object): Promise<LaunchTemplateSummary> {
  const response = await send('/launch-templates', 'POST', body);
  expect(response.status).toBe(HTTP_CREATED);
  const { launchTemplate } = (await response.json()) as { launchTemplate: LaunchTemplateSummary };
  createdTemplateIds.add(launchTemplate.launchTemplateId);
  return launchTemplate;
}

async function getTemplate(launchTemplateId: string): Promise<LaunchTemplateDetail> {
  const response = await send(`/launch-templates/${launchTemplateId}`, 'GET');
  expect(response.status).toBe(HTTP_OK);
  return ((await response.json()) as { launchTemplate: LaunchTemplateDetail }).launchTemplate;
}

async function findGroupId(groupName: string): Promise<string | undefined> {
  const response = await getSeedClient().send(
    new DescribeSecurityGroupsCommand({ Filters: [{ Name: 'group-name', Values: [groupName] }] }),
  );
  return response.SecurityGroups?.[0]?.GroupId;
}

beforeAll(async () => {
  const images = await getSeedClient().send(
    new DescribeImagesCommand({
      Owners: ['amazon'],
      Filters: [
        { Name: 'name', Values: ['al2023-ami-2023*'] },
        { Name: 'architecture', Values: ['x86_64'] },
      ],
    }),
  );
  imageId = images.Images?.[0]?.ImageId ?? '';
  const vpcs = (await (await send('/network/vpcs', 'GET')).json()) as { vpcs: VpcSummary[] };
  defaultVpcId = vpcs.vpcs.find((vpc) => vpc.isDefault)?.vpcId ?? '';
});

afterAll(async () => {
  for (const launchTemplateId of createdTemplateIds) {
    await getSeedClient()
      .send(new DeleteLaunchTemplateCommand({ LaunchTemplateId: launchTemplateId }))
      .catch(() => undefined);
  }
  for (const groupId of createdGroupIds) {
    await getSeedClient()
      .send(new DeleteSecurityGroupCommand({ GroupId: groupId }))
      .catch(() => undefined);
  }
});

describeLive('EC2 launch templates against the emulator', () => {
  it('should create a template and give back its data, versions and tags', async () => {
    // Arrange
    const launchTemplateName = uniqueName(NAME_PREFIX);

    // Act
    const created = await createTemplate({
      launchTemplateName,
      versionDescription: 'first',
      data: {
        imageId,
        instanceType: 't3.micro',
        rootVolume: { deviceName: '/dev/xvda', sizeGiB: 10, volumeType: 'gp3' },
        tagSpecifications: [{ resourceType: 'instance', tags: [{ key: 'Name', value: 'web' }] }],
        metadataOptions: { httpTokens: 'required', httpPutResponseHopLimit: 2 },
        shutdownBehavior: 'terminate',
        userData: USER_DATA,
      },
      tags: [{ key: 'team', value: 'live' }],
    });

    // Assert
    expect(created).toMatchObject({
      launchTemplateName,
      defaultVersionNumber: 1,
      latestVersionNumber: 1,
      tags: [{ key: 'team', value: 'live' }],
    });
    const detail = await getTemplate(created.launchTemplateId);
    expect(detail.versions).toHaveLength(1);
    expect(detail.versions[0]).toMatchObject({
      versionNumber: 1,
      versionDescription: 'first',
      defaultVersion: true,
      data: {
        imageId,
        instanceType: 't3.micro',
        shutdownBehavior: 'terminate',
        userData: USER_DATA,
        blockDevices: [expect.objectContaining({ deviceName: '/dev/xvda', volumeSizeGiB: 10 })],
        tagSpecifications: [{ resourceType: 'instance', tags: [{ key: 'Name', value: 'web' }] }],
        metadataOptions: expect.objectContaining({ httpTokens: 'required' }),
      },
    });
    const listed = (await (await send('/launch-templates', 'GET')).json()) as {
      launchTemplates: LaunchTemplateSummary[];
    };
    expect(listed.launchTemplates.map((item) => item.launchTemplateId)).toContain(
      created.launchTemplateId,
    );
  });

  it('should add versions, move the default and delete versions except the default', async () => {
    // Arrange
    const template = await createTemplate({
      launchTemplateName: uniqueName(NAME_PREFIX),
      data: { imageId, instanceType: 't3.micro' },
    });
    const path = `/launch-templates/${template.launchTemplateId}`;

    // Act
    const versionResponse = await send(`${path}/versions`, 'POST', {
      versionDescription: 'bigger',
      source: {
        launchTemplateId: template.launchTemplateId,
        version: '1',
        settings: { imageId, instanceType: 't3.micro' },
      },
      data: { imageId, instanceType: 't3.small' },
    });
    const setDefault = await send(`${path}/default-version`, 'PUT', { versionNumber: 2 });
    const deleteDefault = await send(`${path}/versions/2`, 'DELETE');
    const deleteFirst = await send(`${path}/versions/1`, 'DELETE');

    // Assert
    expect(versionResponse.status).toBe(HTTP_CREATED);
    const { launchTemplateVersion } = (await versionResponse.json()) as {
      launchTemplateVersion: LaunchTemplateVersionSummary;
    };
    expect(launchTemplateVersion).toMatchObject({
      versionNumber: 2,
      versionDescription: 'bigger',
      data: { imageId, instanceType: 't3.small' },
    });
    expect(setDefault.status).toBe(HTTP_NO_CONTENT);
    expect(deleteDefault.status).toBe(HTTP_BAD_REQUEST);
    expect(deleteFirst.status).toBe(HTTP_NO_CONTENT);
    const detail = await getTemplate(template.launchTemplateId);
    expect(detail.defaultVersionNumber).toBe(2);
    expect(detail.versions.map((version) => version.versionNumber)).toEqual([2]);
  });

  it('should write a subnet as network interface 0 and read it back flat', async () => {
    // Arrange
    const subnets = (await (await send('/network/subnets', 'GET')).json()) as {
      subnets: Array<{ subnetId: string; availabilityZone: string }>;
    };
    const subnet = subnets.subnets.find((item) => item.availabilityZone === 'us-east-1a');

    // Act
    const template = await createTemplate({
      launchTemplateName: uniqueName(NAME_PREFIX),
      data: { imageId, subnetId: subnet?.subnetId, associatePublicIpAddress: false },
    });

    // Assert
    const detail = await getTemplate(template.launchTemplateId);
    expect(detail.versions[0]?.data).toMatchObject({
      subnetId: subnet?.subnetId,
      associatePublicIpAddress: false,
      networkInterfaces: [expect.objectContaining({ deviceIndex: 0 })],
    });
  });

  it('should create the launch-wizard group with the template', async () => {
    // Arrange
    const groupName = uniqueName(`${NAME_PREFIX}-sg`);

    // Act
    const template = await createTemplate({
      launchTemplateName: uniqueName(NAME_PREFIX),
      data: { instanceType: 't3.micro' },
      createSecurityGroup: {
        groupName,
        description: `${groupName} created by a live test`,
        vpcId: defaultVpcId,
        ingress: [{ port: 22, cidr: '10.0.0.0/8' }],
      },
    });

    // Assert
    const groupId = await findGroupId(groupName);
    if (groupId) createdGroupIds.add(groupId);
    expect(groupId).toBeDefined();
    const detail = await getTemplate(template.launchTemplateId);
    expect(detail.versions[0]?.data.securityGroupIds).toEqual([groupId]);
  });

  it('should answer 409 for a taken name and delete the group it created for it', async () => {
    // Arrange
    const launchTemplateName = uniqueName(NAME_PREFIX);
    await createTemplate({ launchTemplateName, data: { instanceType: 't3.micro' } });
    const groupName = uniqueName(`${NAME_PREFIX}-sg`);

    // Act
    const response = await send('/launch-templates', 'POST', {
      launchTemplateName,
      data: { instanceType: 't3.micro' },
      createSecurityGroup: {
        groupName,
        description: `${groupName} created by a live test`,
        vpcId: defaultVpcId,
        ingress: [],
      },
    });

    // Assert
    expect(response.status).toBe(HTTP_CONFLICT);
    expect(await findGroupId(groupName)).toBeUndefined();
  });

  it('should save template tags through the shared tags endpoint', async () => {
    // Arrange
    const template = await createTemplate({
      launchTemplateName: uniqueName(NAME_PREFIX),
      data: { instanceType: 't3.micro' },
    });

    // Act
    const response = await send(`/tags/${template.launchTemplateId}`, 'PUT', {
      tags: [{ key: 'env', value: 'live' }],
    });

    // Assert
    expect(response.status).toBe(HTTP_NO_CONTENT);
    expect((await getTemplate(template.launchTemplateId)).tags).toEqual([
      { key: 'env', value: 'live' },
    ]);
  });

  it('should delete the template, after which it answers 404', async () => {
    // Arrange
    const template = await createTemplate({
      launchTemplateName: uniqueName(NAME_PREFIX),
      data: { instanceType: 't3.micro' },
    });

    // Act
    const response = await send(`/launch-templates/${template.launchTemplateId}`, 'DELETE');

    // Assert
    expect(response.status).toBe(HTTP_NO_CONTENT);
    createdTemplateIds.delete(template.launchTemplateId);
    const missing = await send(`/launch-templates/${template.launchTemplateId}`, 'GET');
    expect(missing.status).toBe(HTTP_NOT_FOUND);
  });

  it('should refuse empty data with a message instead of the emulator error', async () => {
    // Act
    const response = await send('/launch-templates', 'POST', {
      launchTemplateName: uniqueName(NAME_PREFIX),
      data: {},
    });

    // Assert
    expect(response.status).toBe(HTTP_BAD_REQUEST);
    expect(((await response.json()) as { error: { code: string } }).error.code).toBe(
      'MalformedInput',
    );
  });
});
