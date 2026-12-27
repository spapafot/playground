import { describe, expect, it } from 'vitest';
import {
  type MetadataFilterDto,
  toDistillationDto,
  toInvocationLogsConfig,
  toInvocationLogsDto,
} from './distillation.js';

const S3_URI = 's3://lc-bucket/logs/';
const DEPARTMENT: MetadataFilterDto = { key: 'department', condition: 'equals', value: 'HR' };
const TEAM: MetadataFilterDto = { key: 'team', condition: 'notEquals', value: 'lab' };

function configWith(metadataFilters: MetadataFilterDto[]) {
  return toInvocationLogsConfig({ s3Uri: S3_URI, usesResponses: true, metadataFilters });
}

describe('distillation', () => {
  it('should send a single filter on its own and several as a list', () => {
    expect(configWith([]).invocationLogsConfig?.requestMetadataFilters).toBeUndefined();
    expect(configWith([DEPARTMENT]).invocationLogsConfig?.requestMetadataFilters).toEqual({
      equals: { department: 'HR' },
    });
    expect(configWith([DEPARTMENT, TEAM]).invocationLogsConfig?.requestMetadataFilters).toEqual({
      andAll: [{ equals: { department: 'HR' } }, { notEquals: { team: 'lab' } }],
    });
  });

  it.each([[[]], [[DEPARTMENT]], [[DEPARTMENT, TEAM]]])(
    'should read the filters back as they were sent: %j',
    (metadataFilters) => {
      expect(toInvocationLogsDto(configWith(metadataFilters))).toEqual({
        s3Uri: S3_URI,
        usesResponses: true,
        metadataFilters,
        matchesAnyFilter: false,
      });
    },
  );

  it('should tell filters of which one is enough, which only the API can make', () => {
    const logs = toInvocationLogsDto({
      invocationLogsConfig: {
        invocationLogSource: { s3Uri: S3_URI },
        requestMetadataFilters: {
          orAll: [{ equals: { department: 'HR' } }, { notEquals: { team: 'lab' } }],
        } as never,
      },
    });

    expect(logs).toMatchObject({
      usesResponses: false,
      metadataFilters: [DEPARTMENT, TEAM],
      matchesAnyFilter: true,
    });
  });

  it('should answer nothing for a job that has no teacher and reads no logs', () => {
    expect(toDistillationDto(undefined)).toBeNull();
    expect(toInvocationLogsDto({ s3Uri: S3_URI })).toBeNull();
  });
});
