import { request } from '../../../api/client';

export interface CredentialReport {
  generatedTime: string | null;
  /** CSV, one line per user after the header. */
  content: string;
}

export const credentialReportApi = {
  /** Generates a report unless IAM still keeps one from the last four hours. */
  getReport: async (): Promise<CredentialReport> =>
    (await request<{ report: CredentialReport }>('/iam/credential-report', { method: 'POST' }))
      .report,
};
