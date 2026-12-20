import { request } from '../../../api/client';
import type { ExportInput, TableExport } from '../dynamodb-types';

const EXPORTS_PATH = '/dynamodb/exports';

export const exportsApi = {
  listExports: async (): Promise<TableExport[]> => {
    const body = await request<{ exports: TableExport[] }>(EXPORTS_PATH);
    return body.exports;
  },

  getExport: async (exportArn: string): Promise<TableExport> => {
    const body = await request<{ export: TableExport }>(
      `${EXPORTS_PATH}/${encodeURIComponent(exportArn)}`,
    );
    return body.export;
  },

  exportTable: async (input: ExportInput): Promise<TableExport> => {
    const body = await request<{ export: TableExport }>(EXPORTS_PATH, {
      method: 'POST',
      body: input,
    });
    return body.export;
  },
};
