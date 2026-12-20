import { request } from '../../../api/client';
import type { BulkOperation, BulkPutInput } from '../dynamodb-types';

const BULK_OPERATIONS_PATH = '/dynamodb/bulk-operations';

export const bulkOperationsApi = {
  listBulkOperations: async (): Promise<BulkOperation[]> => {
    const body = await request<{ operations: BulkOperation[] }>(BULK_OPERATIONS_PATH);
    return body.operations;
  },

  getBulkOperation: async (operationArn: string): Promise<BulkOperation> => {
    const body = await request<{ operation: BulkOperation }>(
      `${BULK_OPERATIONS_PATH}/${encodeURIComponent(operationArn)}`,
    );
    return body.operation;
  },

  cancelBulkOperation: (operationArn: string): Promise<void> =>
    request<void>(`${BULK_OPERATIONS_PATH}/${encodeURIComponent(operationArn)}/cancel`, {
      method: 'POST',
    }),

  startBulkPut: async (input: BulkPutInput): Promise<BulkOperation> => {
    const body = await request<{ operation: BulkOperation }>(BULK_OPERATIONS_PATH, {
      method: 'POST',
      body: input,
    });
    return body.operation;
  },
};
