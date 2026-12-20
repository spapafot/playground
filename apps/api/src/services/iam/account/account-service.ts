import { GetAccountSummaryCommand, type IAMClient } from '@aws-sdk/client-iam';
import { type AccountSummary, toAccountSummary } from '../iam-mappers.js';

export function createAccountService(getClient: () => IAMClient) {
  async function getAccountSummary(): Promise<AccountSummary> {
    const response = await getClient().send(new GetAccountSummaryCommand({}));
    return toAccountSummary(response.SummaryMap);
  }

  return {
    getAccountSummary,
  };
}

export type AccountService = ReturnType<typeof createAccountService>;
