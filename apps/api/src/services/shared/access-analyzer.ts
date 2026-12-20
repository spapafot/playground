import {
  type AccessAnalyzerClient,
  type AnalyzerSummary,
  CreateAnalyzerCommand,
  type CreateAnalyzerRequest,
  DeleteAnalyzerCommand,
  ListAnalyzersCommand,
  type Type,
} from '@aws-sdk/client-accessanalyzer';

/**
 * The Access Analyzer analyzer calls that both the S3 console (IAM Access Analyzer for S3) and
 * the IAM console (Analyzer settings) make.
 */

/** Every analyzer of the account, or only those of one type, across all pages. */
export async function listAnalyzers(
  client: AccessAnalyzerClient,
  type?: Type,
): Promise<AnalyzerSummary[]> {
  const analyzers: AnalyzerSummary[] = [];
  let nextToken: string | undefined;
  do {
    const page = await client.send(new ListAnalyzersCommand({ type, nextToken }));
    analyzers.push(...(page.analyzers ?? []));
    nextToken = page.nextToken;
  } while (nextToken);
  return analyzers;
}

export async function createAnalyzer(
  client: AccessAnalyzerClient,
  input: CreateAnalyzerRequest,
): Promise<string> {
  const response = await client.send(new CreateAnalyzerCommand(input));
  return response.arn ?? '';
}

export async function deleteAnalyzer(client: AccessAnalyzerClient, name: string): Promise<void> {
  await client.send(new DeleteAnalyzerCommand({ analyzerName: name }));
}
