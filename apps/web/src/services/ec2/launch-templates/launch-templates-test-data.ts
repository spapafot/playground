import { emptyTemplateData } from '../launch/launch-test-data';
import type {
  LaunchTemplateData,
  LaunchTemplateDetail,
  LaunchTemplateSummary,
  LaunchTemplateVersionSummary,
} from './launch-templates-types';

export const TEMPLATE_ID = 'lt-0000000000000034b';
export const TEMPLATE_NAME = 'web-servers';
const CREATED_BY = 'arn:aws:iam::000000000000:root';
const CREATE_TIME = '2026-11-15T10:00:00.000Z';

export const launchTemplatesApiUrls = {
  list: '/api/ec2/launch-templates',
  detail: (launchTemplateId: string) => `/api/ec2/launch-templates/${launchTemplateId}`,
  defaultVersion: (launchTemplateId: string) =>
    `/api/ec2/launch-templates/${launchTemplateId}/default-version`,
  version: (launchTemplateId: string, versionNumber: number) =>
    `/api/ec2/launch-templates/${launchTemplateId}/versions/${versionNumber}`,
};

function templateVersion(
  versionNumber: number,
  data: LaunchTemplateData,
  overrides: Partial<LaunchTemplateVersionSummary> = {},
): LaunchTemplateVersionSummary {
  return {
    launchTemplateId: TEMPLATE_ID,
    launchTemplateName: TEMPLATE_NAME,
    versionNumber,
    versionDescription: `Version ${versionNumber}`,
    defaultVersion: false,
    createTime: CREATE_TIME,
    createdBy: CREATED_BY,
    data,
    ...overrides,
  };
}

/** Version 1 (the default) runs t3.micro; version 2 changes it to t3.small. */
export function twoVersionTemplate(
  overrides: Partial<LaunchTemplateDetail> = {},
): LaunchTemplateDetail {
  const first = emptyTemplateData({
    imageId: 'ami-0000000000000004c',
    instanceType: 't3.micro',
    blockDevices: [
      {
        deviceName: '/dev/xvda',
        snapshotId: null,
        volumeSizeGiB: 10,
        volumeType: 'gp3',
        iops: null,
        throughput: null,
        encrypted: null,
        kmsKeyId: null,
        deleteOnTermination: true,
        isEbs: true,
      },
    ],
    tagSpecifications: [
      { resourceType: 'instance', tags: [{ key: 'Name', value: 'web' }] },
      { resourceType: 'volume', tags: [{ key: 'Name', value: 'web' }] },
    ],
    monitoring: true,
    metadataOptions: {
      httpEndpoint: 'enabled',
      httpTokens: 'required',
      httpPutResponseHopLimit: 2,
      httpProtocolIpv6: null,
      instanceMetadataTags: null,
    },
    userData: btoa('#!/bin/bash\necho hello\n'),
  });
  return {
    launchTemplateId: TEMPLATE_ID,
    launchTemplateName: TEMPLATE_NAME,
    defaultVersionNumber: 1,
    latestVersionNumber: 2,
    createTime: CREATE_TIME,
    createdBy: CREATED_BY,
    tags: [{ key: 'team', value: 'blue' }],
    versions: [
      templateVersion(2, { ...first, instanceType: 't3.small' }),
      templateVersion(1, first, { defaultVersion: true }),
    ],
    ...overrides,
  };
}

/** The list's view of a template: the detail without its versions. */
export function templateSummary(
  overrides: Partial<LaunchTemplateDetail> = {},
): LaunchTemplateSummary {
  const template = twoVersionTemplate(overrides);
  return {
    launchTemplateId: template.launchTemplateId,
    launchTemplateName: template.launchTemplateName,
    defaultVersionNumber: template.defaultVersionNumber,
    latestVersionNumber: template.latestVersionNumber,
    createTime: template.createTime,
    createdBy: template.createdBy,
    tags: template.tags,
  };
}
