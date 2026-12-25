import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { DialogError } from '../../../components/DialogError';
import { dialogFailure } from '../../../components/dialog-failure';
import { JsonBlock } from '../../../components/JsonBlock';
import { EMPTY_VALUE } from '../../../config';
import { type IdentitySourceRow, testableSources } from './authorizer-form-model';
import { useTestAuthorizer } from './rest-authorizers-queries';
import type {
  RestAuthorizer,
  TestAuthorizerInput,
  TestAuthorizerResult,
} from './rest-authorizers-types';

/** API Gateway reports 0 when the authorizer allowed the call; the client would get 200. */
const ALLOWED_CLIENT_STATUS = 0;
const ALLOWED_HTTP_STATUS = 200;

function sourceLabel(row: IdentitySourceRow): string {
  if (row.type === 'header') return `Header: ${row.key}`;
  if (row.type === 'querystring') return `Query string: ${row.key}`;
  return `Stage variable: ${row.key}`;
}

function buildTestInput(sources: IdentitySourceRow[], values: string[]): TestAuthorizerInput {
  const headers: Record<string, string> = {};
  const stageVariables: Record<string, string> = {};
  const query = new URLSearchParams();
  sources.forEach((row, index) => {
    const value = values[index] ?? '';
    if (row.type === 'header') headers[row.key] = value;
    else if (row.type === 'querystring') query.append(row.key, value);
    else stageVariables[row.key] = value;
  });
  const queryString = query.toString();
  return {
    headers,
    ...(queryString ? { pathWithQueryString: `/?${queryString}` } : {}),
    stageVariables,
  };
}

function formatClientStatus(status: number | null): string {
  if (status === null) return EMPTY_VALUE;
  return String(status === ALLOWED_CLIENT_STATUS ? ALLOWED_HTTP_STATUS : status);
}

function LabeledJsonBlock({ label, text }: { label: string; text: string }) {
  return (
    <SpaceBetween size="xxs">
      <Box variant="awsui-key-label">{label}</Box>
      <JsonBlock text={text} label={label} />
    </SpaceBetween>
  );
}

function TestResult({ result }: { result: TestAuthorizerResult }) {
  const claims = Object.entries(result.claims);
  return (
    <SpaceBetween size="m">
      <KeyValuePairs
        columns={3}
        items={[
          { label: 'Response code', value: formatClientStatus(result.clientStatus) },
          { label: 'Latency (ms)', value: result.latency ?? EMPTY_VALUE },
          { label: 'Principal ID', value: result.principalId ?? EMPTY_VALUE },
        ]}
      />
      {result.policy && <LabeledJsonBlock label="Policy" text={result.policy} />}
      {claims.length > 0 && (
        <LabeledJsonBlock label="Claims" text={JSON.stringify(result.claims, null, 2)} />
      )}
      <LabeledJsonBlock label="Log" text={result.log || EMPTY_VALUE} />
    </SpaceBetween>
  );
}

interface TestAuthorizerModalProps {
  apiId: string;
  authorizer: RestAuthorizer;
  onDismiss: () => void;
}

/** Built without a capture: the console's "Test authorizer" with one value per source. */
export function TestAuthorizerModal({ apiId, authorizer, onDismiss }: TestAuthorizerModalProps) {
  const test = useTestAuthorizer(apiId, authorizer.id);
  const sources = testableSources(authorizer);
  const [values, setValues] = useState<string[]>(() => sources.map(() => ''));
  const failure = dialogFailure(test.error, `Failed to test authorizer ${authorizer.name}`);

  function runTest(): void {
    test.mutate(buildTestInput(sources, values));
  }

  return (
    <Modal
      visible
      size="large"
      header={`Test authorizer ${authorizer.name}`}
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Close
            </Button>
            <Button variant="primary" loading={test.isPending} onClick={runTest}>
              Test authorizer
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="l">
        {sources.length === 0 && (
          <Box>This authorizer has no header, query string or stage variable to fill in.</Box>
        )}
        {sources.map((row, index) => (
          <FormField key={`${row.type}.${row.key}`} label={sourceLabel(row)}>
            <Input
              value={values[index] ?? ''}
              ariaLabel={sourceLabel(row)}
              onChange={({ detail }) =>
                setValues((current) =>
                  current.map((value, valueIndex) => (valueIndex === index ? detail.value : value)),
                )
              }
            />
          </FormField>
        ))}
        {failure && <DialogError error={failure} />}
        {test.data && <TestResult result={test.data} />}
      </SpaceBetween>
    </Modal>
  );
}
