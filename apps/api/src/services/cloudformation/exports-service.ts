import {
  type CloudFormationClient,
  paginateListExports,
  paginateListImports,
} from '@aws-sdk/client-cloudformation';
import { isNotImportedError } from './cloudformation-errors.js';

export interface StackExportDto {
  name: string;
  value: string | null;
  /** The stack that exports the value. */
  stackId: string;
}

export function createExportsService(getClient: () => CloudFormationClient) {
  async function listExports(): Promise<StackExportDto[]> {
    const exports: StackExportDto[] = [];
    for await (const page of paginateListExports({ client: getClient() }, {})) {
      exports.push(
        ...(page.Exports ?? []).map((entry) => ({
          name: entry.Name ?? '',
          value: entry.Value ?? null,
          stackId: entry.ExportingStackId ?? '',
        })),
      );
    }
    return exports;
  }

  /** The names of the stacks that use the export. */
  async function listImports(exportName: string): Promise<string[]> {
    const stackNames: string[] = [];
    try {
      for await (const page of paginateListImports(
        { client: getClient() },
        { ExportName: exportName },
      )) {
        stackNames.push(...(page.Imports ?? []));
      }
    } catch (error) {
      if (!isNotImportedError(error)) throw error;
    }
    return stackNames;
  }

  return { listExports, listImports };
}

export type ExportsService = ReturnType<typeof createExportsService>;
