import { DescribeTableCommand, paginateListTables } from '@aws-sdk/client-dynamodb';
import type { EventBridgeContext } from '../eventbridge-context.js';

export interface TableStream {
  tableName: string;
  streamArn: string;
}

/** The DynamoDB tables whose stream is on. ListTables names the tables only, hence the reads. */
export async function listTableStreams(context: EventBridgeContext): Promise<TableStream[]> {
  const client = context.dynamodb();
  const tableNames: string[] = [];
  for await (const page of paginateListTables({ client }, {})) {
    tableNames.push(...(page.TableNames ?? []));
  }
  const streams = await Promise.all(
    tableNames.map(async (tableName) => {
      const { Table: table } = await client.send(
        new DescribeTableCommand({ TableName: tableName }),
      );
      return table?.StreamSpecification?.StreamEnabled && table.LatestStreamArn
        ? [{ tableName, streamArn: table.LatestStreamArn }]
        : [];
    }),
  );
  return streams.flat();
}
