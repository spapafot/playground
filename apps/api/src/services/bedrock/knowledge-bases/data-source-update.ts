import {
  type DataSource,
  type DataSourceConfiguration,
  UpdateDataSourceCommand,
  type VectorIngestionConfiguration,
} from '@aws-sdk/client-bedrock-agent';
import { assertNotChangedByBoth } from '../../shared/merge-edit.js';
import type { BedrockContext } from '../bedrock-context.js';
import { assertLocationBucket } from '../shared/location-bucket.js';
import {
  type LoadedParsing,
  type ParsingSettings,
  toParsingConfiguration,
} from './ingestion-settings.js';
import {
  type DataSourceDto,
  getDataSourceRecord,
  parseS3Uri,
  toDataSourceDto,
} from './knowledge-bases-service.js';

/** The settings that have parts: the bucket and the prefix, the parser with its model and prompt. */
export interface DataSourceUnits {
  s3Uri: string | null;
  parsing: LoadedParsing | null;
}

/** What to change in a data source. A field that is left out stays as it is. */
export interface UpdateDataSourceInput {
  name?: string;
  /** Empty removes it. */
  description?: string;
  s3Uri?: string;
  dataDeletionPolicy?: 'DELETE' | 'RETAIN';
  /** Null for the default parser. */
  parsing?: ParsingSettings | null;
  /** Null for the key of Bedrock. */
  kmsKeyArn?: string | null;
  /** What the form was opened with: a save that would undo a later change is refused. */
  loaded?: Partial<DataSourceUnits>;
}

function withS3Uri(
  configuration: DataSourceConfiguration | undefined,
  s3Uri: string,
): DataSourceConfiguration {
  const stored = configuration?.s3Configuration;
  if (!configuration || !stored) {
    throw Object.assign(new Error('Only a data source of the type Amazon S3 has an S3 URI.'), {
      name: 'ValidationException',
      $metadata: { httpStatusCode: 400 },
    });
  }
  const { bucketArn, prefix } = parseS3Uri(s3Uri);
  return {
    ...configuration,
    s3Configuration: {
      ...stored,
      bucketArn,
      inclusionPrefixes: prefix ? [prefix] : undefined,
      // The account of a bucket says nothing about another bucket
      bucketOwnerAccountId:
        bucketArn === stored.bucketArn ? stored.bucketOwnerAccountId : undefined,
    },
  };
}

/** Keeps the options of the parser that Playground does not show, as long as it stays the same. */
function withParsing(
  configuration: VectorIngestionConfiguration | undefined,
  parsing: ParsingSettings | null,
): VectorIngestionConfiguration {
  if (!parsing) return { ...configuration, parsingConfiguration: undefined };
  const stored = configuration?.parsingConfiguration;
  const edited = toParsingConfiguration(parsing);
  if (!stored || stored.parsingStrategy !== edited.parsingStrategy) {
    return { ...configuration, parsingConfiguration: edited };
  }
  const model = edited.bedrockFoundationModelConfiguration;
  return {
    ...configuration,
    parsingConfiguration: {
      ...stored,
      bedrockFoundationModelConfiguration: model && {
        ...stored.bedrockFoundationModelConfiguration,
        ...model,
      },
    },
  };
}

function assertUnitsNotChanged(current: DataSource, input: UpdateDataSourceInput): void {
  const { s3Uri, parsing } = toDataSourceDto(current);
  const units: DataSourceUnits = { s3Uri, parsing };
  assertNotChangedByBoth(
    `The data source ${current.name ?? ''}`,
    {
      current: units,
      edited: {
        s3Uri: input.s3Uri ?? s3Uri,
        parsing: input.parsing === undefined ? parsing : input.parsing,
      },
      loaded: { ...units, ...input.loaded },
    },
    ['s3Uri', 'parsing'],
  );
}

function toEncryption({ kmsKeyArn }: UpdateDataSourceInput, current: DataSource) {
  if (kmsKeyArn === undefined) return current.serverSideEncryptionConfiguration;
  return kmsKeyArn === null ? undefined : { kmsKeyArn };
}

/**
 * UpdateDataSource replaces the whole data source, so this sends everything that is stored, with
 * the changes. Bedrock refuses a request whose chunking is not the stored one.
 */
export async function updateDataSource(
  context: BedrockContext,
  knowledgeBaseId: string,
  dataSourceId: string,
  input: UpdateDataSourceInput,
): Promise<DataSourceDto> {
  const current = await getDataSourceRecord(context, knowledgeBaseId, dataSourceId);
  assertUnitsNotChanged(current, input);
  let { dataSourceConfiguration } = current;
  if (input.s3Uri !== undefined) {
    dataSourceConfiguration = withS3Uri(dataSourceConfiguration, input.s3Uri);
    await assertLocationBucket(context, input.s3Uri);
  }
  const response = await context.agent().send(
    new UpdateDataSourceCommand({
      knowledgeBaseId,
      dataSourceId,
      name: input.name ?? current.name,
      description: (input.description ?? current.description) || undefined,
      dataDeletionPolicy: input.dataDeletionPolicy ?? current.dataDeletionPolicy,
      dataSourceConfiguration,
      vectorIngestionConfiguration:
        input.parsing === undefined
          ? current.vectorIngestionConfiguration
          : withParsing(current.vectorIngestionConfiguration, input.parsing),
      serverSideEncryptionConfiguration: toEncryption(input, current),
    }),
  );
  if (!response.dataSource) throw new Error('UpdateDataSource returned no data source.');
  return toDataSourceDto(response.dataSource);
}
