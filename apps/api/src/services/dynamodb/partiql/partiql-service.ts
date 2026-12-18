import { ExecuteStatementCommand } from '@aws-sdk/client-dynamodb';
import {
  fromSdkItem,
  toSdkValue,
  type WireAttributeValue,
  type WireItem,
} from '../attribute-codec.js';
import type { DynamodbContext } from '../dynamodb-context.js';

export interface StatementInput {
  statement: string;
  /** Values for the statement's ? placeholders, in order, as DynamoDB JSON. */
  parameters: WireAttributeValue[];
  nextToken?: string;
  limit?: number;
}

export interface StatementResult {
  items: WireItem[];
  /** Present while the statement has more results; send it back for the next page. */
  nextToken: string | null;
}

/** One PartiQL statement, as the console's PartiQL editor runs it. */
export function createPartiqlService(context: DynamodbContext) {
  async function executeStatement(input: StatementInput): Promise<StatementResult> {
    const parameters = input.parameters.map(toSdkValue);
    const response = await context.dynamodb().send(
      new ExecuteStatementCommand({
        Statement: input.statement,
        Parameters: parameters.length > 0 ? parameters : undefined,
        NextToken: input.nextToken,
        Limit: input.limit,
      }),
    );
    return {
      items: (response.Items ?? []).map(fromSdkItem),
      nextToken: response.NextToken ?? null,
    };
  }

  return { executeStatement };
}

export type PartiqlService = ReturnType<typeof createPartiqlService>;
