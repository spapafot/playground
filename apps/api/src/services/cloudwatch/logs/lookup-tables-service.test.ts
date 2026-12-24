import {
  CloudWatchLogsClient,
  CreateLookupTableCommand,
  DeleteLookupTableCommand,
  DescribeLookupTablesCommand,
  GetLookupTableCommand,
  UpdateLookupTableCommand,
} from '@aws-sdk/client-cloudwatch-logs';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createLookupTablesService } from './lookup-tables-service.js';

const TABLE_ARN = 'arn:aws:logs:us-east-1:000000000000:lookup-table:codes';
const LAST_UPDATED = 1_797_750_772_317;
const TABLE_BODY = 'code,label\nc1,one\n';
const codesTable = {
  lookupTableArn: TABLE_ARN,
  lookupTableName: 'codes',
  description: 'Error codes',
  tableFields: ['code', 'label'],
  recordsCount: 1,
  sizeBytes: 18,
  lastUpdatedTime: LAST_UPDATED,
};

const logsMock = mockClient(CloudWatchLogsClient);
const service = createLookupTablesService(() => new CloudWatchLogsClient({ region: 'us-east-1' }));

beforeEach(() => {
  logsMock.reset();
});

describe('lookup tables service', () => {
  it('should list every page of lookup tables sorted by name', async () => {
    // Arrange
    logsMock
      .on(DescribeLookupTablesCommand)
      .resolvesOnce({ lookupTables: [codesTable], nextToken: 'next' })
      .resolvesOnce({ lookupTables: [{ lookupTableName: 'agents', lookupTableArn: 'arn:a' }] });

    // Act
    const tables = await service.listLookupTables();

    // Assert
    expect(tables).toEqual([
      {
        name: 'agents',
        arn: 'arn:a',
        description: '',
        fields: [],
        recordCount: 0,
        sizeBytes: 0,
        lastUpdatedTime: null,
      },
      {
        name: 'codes',
        arn: TABLE_ARN,
        description: 'Error codes',
        fields: ['code', 'label'],
        recordCount: 1,
        sizeBytes: 18,
        lastUpdatedTime: new Date(LAST_UPDATED).toISOString(),
      },
    ]);
    expect(logsMock.commandCalls(DescribeLookupTablesCommand)[1]?.args[0].input).toEqual({
      nextToken: 'next',
    });
  });

  it('should read a table by name with its CSV content', async () => {
    // Arrange
    logsMock.on(DescribeLookupTablesCommand).resolves({ lookupTables: [codesTable] });
    logsMock.on(GetLookupTableCommand).resolves({ tableBody: TABLE_BODY });

    // Act
    const table = await service.getLookupTable('codes');

    // Assert
    expect(table).toMatchObject({
      name: 'codes',
      fields: ['code', 'label'],
      tableBody: TABLE_BODY,
    });
    expect(logsMock.commandCalls(GetLookupTableCommand)[0]?.args[0].input).toEqual({
      lookupTableArn: TABLE_ARN,
    });
  });

  it('should answer 404 for a table that does not exist', async () => {
    // Arrange
    logsMock.on(DescribeLookupTablesCommand).resolves({ lookupTables: [] });

    // Act
    const result = service.deleteLookupTable('missing');

    // Assert
    await expect(result).rejects.toMatchObject({
      name: 'ResourceNotFoundException',
      message: 'The lookup table missing does not exist.',
      $metadata: { httpStatusCode: 404 },
    });
    expect(logsMock.commandCalls(DeleteLookupTableCommand)).toHaveLength(0);
  });

  it('should create a table without an empty description', async () => {
    // Arrange
    logsMock
      .on(DescribeLookupTablesCommand)
      .resolvesOnce({ lookupTables: [] })
      .resolves({ lookupTables: [{ ...codesTable, description: undefined }] });
    logsMock.on(CreateLookupTableCommand).resolves({ lookupTableArn: TABLE_ARN });
    logsMock.on(GetLookupTableCommand).resolves({ tableBody: TABLE_BODY });

    // Act
    const table = await service.createLookupTable('codes', {
      description: '',
      tableBody: TABLE_BODY,
    });

    // Assert
    expect(logsMock.commandCalls(CreateLookupTableCommand)[0]?.args[0].input).toEqual({
      lookupTableName: 'codes',
      description: undefined,
      tableBody: TABLE_BODY,
    });
    expect(table).toMatchObject({ name: 'codes', description: '', tableBody: TABLE_BODY });
  });

  it('should refuse a name that another table has with 409', async () => {
    // Arrange
    logsMock.on(DescribeLookupTablesCommand).resolves({ lookupTables: [codesTable] });

    // Act
    const result = service.createLookupTable('codes', { description: '', tableBody: TABLE_BODY });

    // Assert
    await expect(result).rejects.toMatchObject({
      message: 'A lookup table named codes already exists.',
      $metadata: { httpStatusCode: 409 },
    });
    expect(logsMock.commandCalls(CreateLookupTableCommand)).toHaveLength(0);
  });

  it('should replace the content and send an empty description to clear it', async () => {
    // Arrange
    logsMock.on(DescribeLookupTablesCommand).resolves({ lookupTables: [codesTable] });
    logsMock.on(UpdateLookupTableCommand).resolves({ lookupTableArn: TABLE_ARN });
    logsMock.on(GetLookupTableCommand).resolves({ tableBody: 'code\nc2\n' });

    // Act
    const table = await service.updateLookupTable('codes', {
      description: '',
      tableBody: 'code\nc2\n',
    });

    // Assert
    expect(logsMock.commandCalls(UpdateLookupTableCommand)[0]?.args[0].input).toEqual({
      lookupTableArn: TABLE_ARN,
      description: '',
      tableBody: 'code\nc2\n',
    });
    expect(table.tableBody).toBe('code\nc2\n');
  });

  describe('when the table changed since the form was opened', () => {
    const loaded = { description: 'Codes', tableBody: 'code\nc1\n' };

    beforeEach(() => {
      logsMock
        .on(DescribeLookupTablesCommand)
        .resolves({ lookupTables: [{ ...codesTable, description: 'Codes' }] });
      logsMock.on(UpdateLookupTableCommand).resolves({ lookupTableArn: TABLE_ARN });
      logsMock.on(GetLookupTableCommand).resolves({ tableBody: 'code\nadded elsewhere\n' });
    });

    it('should keep the new content when only the description was edited', async () => {
      // Act
      await service.updateLookupTable('codes', { ...loaded, description: 'Error codes' }, loaded);

      // Assert
      expect(logsMock.commandCalls(UpdateLookupTableCommand)[0]?.args[0].input).toEqual({
        lookupTableArn: TABLE_ARN,
        description: 'Error codes',
        tableBody: 'code\nadded elsewhere\n',
      });
    });

    it('should refuse to replace content that was edited in both places', async () => {
      // Act
      const save = service.updateLookupTable(
        'codes',
        { ...loaded, tableBody: 'code\nc2\n' },
        loaded,
      );

      // Assert
      await expect(save).rejects.toMatchObject({ name: 'ChangedSinceOpened' });
      expect(logsMock.commandCalls(UpdateLookupTableCommand)).toHaveLength(0);
    });
  });

  it('should delete a table by its ARN', async () => {
    // Arrange
    logsMock.on(DescribeLookupTablesCommand).resolves({ lookupTables: [codesTable] });
    logsMock.on(DeleteLookupTableCommand).resolves({});

    // Act
    await service.deleteLookupTable('codes');

    // Assert
    expect(logsMock.commandCalls(DeleteLookupTableCommand)[0]?.args[0].input).toEqual({
      lookupTableArn: TABLE_ARN,
    });
  });
});
