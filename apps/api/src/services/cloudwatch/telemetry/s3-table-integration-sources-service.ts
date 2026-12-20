import {
  AssociateSourceToS3TableIntegrationCommand,
  type CloudWatchLogsClient,
  DisassociateSourceFromS3TableIntegrationCommand,
  paginateListSourcesForS3TableIntegration,
  type S3TableIntegrationSource,
} from '@aws-sdk/client-cloudwatch-logs';
import { notFoundError } from '../cloudwatch-errors.js';

// The list answers a missing integration with a ValidationException; the associate with a 404
const INTEGRATION_NOT_FOUND_PREFIX = 'Integration not found';

/** One data source whose log events CloudWatch Logs delivers to the integration's tables. */
export interface S3TableIntegrationDataSource {
  /** The association's identifier, which removing it takes. */
  identifier: string;
  name: string;
  type: string;
  /** ACTIVE, UNHEALTHY, FAILED or DATA_SOURCE_DELETE_IN_PROGRESS. */
  status: string;
  statusReason: string | null;
  created: string | null;
}

export interface AssociateDataSourceInput {
  name: string;
  type: string;
}

function toDataSource(source: S3TableIntegrationSource): S3TableIntegrationDataSource {
  return {
    identifier: source.identifier ?? '',
    name: source.dataSource?.name ?? '',
    type: source.dataSource?.type ?? '',
    status: source.status ?? '',
    statusReason: source.statusReason ?? null,
    created:
      source.createdTimeStamp === undefined
        ? null
        : new Date(source.createdTimeStamp).toISOString(),
  };
}

function isMissingIntegration(error: unknown): boolean {
  return (
    error instanceof Error &&
    error.name === 'ValidationException' &&
    error.message.startsWith(INTEGRATION_NOT_FOUND_PREFIX)
  );
}

/**
 * The data sources of an S3 table integration, on CloudWatch Logs: the integration itself is an
 * observability admin resource, its associations are CloudWatch Logs ones.
 */
export function createS3TableIntegrationSourcesService(getClient: () => CloudWatchLogsClient) {
  return {
    async listSources(integrationArn: string): Promise<S3TableIntegrationDataSource[]> {
      const sources: S3TableIntegrationDataSource[] = [];
      try {
        const pages = paginateListSourcesForS3TableIntegration(
          { client: getClient() },
          { integrationArn },
        );
        for await (const page of pages) {
          sources.push(...(page.sources ?? []).map(toDataSource));
        }
      } catch (error) {
        if (isMissingIntegration(error)) {
          throw notFoundError(`S3 table integration ${integrationArn} was not found.`);
        }
        throw error;
      }
      return sources;
    },

    /** Associating a data source that is already associated answers its identifier again. */
    async associateSource(
      integrationArn: string,
      dataSource: AssociateDataSourceInput,
    ): Promise<string> {
      const output = await getClient().send(
        new AssociateSourceToS3TableIntegrationCommand({ integrationArn, dataSource }),
      );
      return output.identifier ?? '';
    },

    /**
     * The data source stops reaching the tables at once; its data in them is deleted after, while
     * the association reports DATA_SOURCE_DELETE_IN_PROGRESS.
     */
    async disassociateSource(identifier: string): Promise<void> {
      await getClient().send(new DisassociateSourceFromS3TableIntegrationCommand({ identifier }));
    },
  };
}

export type S3TableIntegrationSourcesService = ReturnType<
  typeof createS3TableIntegrationSourcesService
>;
