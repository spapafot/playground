import { request } from '../../../api/client';
import type { ImportInput, TableImport } from '../dynamodb-types';

const IMPORTS_PATH = '/dynamodb/imports';

export const importsApi = {
  listImports: async (): Promise<TableImport[]> => {
    const body = await request<{ imports: TableImport[] }>(IMPORTS_PATH);
    return body.imports;
  },

  getImport: async (importArn: string): Promise<TableImport> => {
    const body = await request<{ import: TableImport }>(
      `${IMPORTS_PATH}/${encodeURIComponent(importArn)}`,
    );
    return body.import;
  },

  importTable: async (input: ImportInput): Promise<TableImport> => {
    const body = await request<{ import: TableImport }>(IMPORTS_PATH, {
      method: 'POST',
      body: input,
    });
    return body.import;
  },
};
