import { request } from '../../../api/client';
import type { StatementInput, StatementResult } from '../dynamodb-types';

export const partiqlApi = {
  executeStatement: async (input: StatementInput): Promise<StatementResult> => {
    const body = await request<{ result: StatementResult }>('/dynamodb/partiql', {
      method: 'POST',
      body: input,
    });
    return body.result;
  },
};
