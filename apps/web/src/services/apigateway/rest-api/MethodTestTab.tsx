import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { type FormEvent, useState } from 'react';

import { JsonBlock } from '../../../components/JsonBlock';
import { EMPTY_VALUE } from '../../../config';
import { useTestInvokeMethod } from '../apigateway-queries';
import type { TestInvokeResult } from '../apigateway-types';
import { useFormFlash } from '../../../shell/use-form-flash';
import {
  buildTestPath,
  formatResponseBody,
  parseHeaderLines,
  pathParameters,
} from './rest-api-model';

const RESULT_COLUMNS = 3;
const JSON_INDENT = 2;

interface MethodTestTabProps {
  apiId: string;
  resourceId: string;
  httpMethod: string;
  path: string;
}

interface TestRun {
  request: string;
  result: TestInvokeResult;
}

function TestResult({ run }: { run: TestRun }) {
  const { result } = run;
  return (
    <Container header={<Header variant="h2">Test results</Header>}>
      <SpaceBetween size="l">
        <KeyValuePairs
          columns={RESULT_COLUMNS}
          items={[
            { label: 'Request', value: run.request },
            {
              label: 'Status',
              value: result.status === null ? EMPTY_VALUE : String(result.status),
            },
            {
              label: 'Latency (ms)',
              value: result.latency === null ? EMPTY_VALUE : String(result.latency),
            },
          ]}
        />
        <FormField label="Response body">
          <JsonBlock text={formatResponseBody(result.body)} label="Response body" showCopyButton />
        </FormField>
        <FormField label="Response headers">
          <JsonBlock
            text={JSON.stringify(result.headers, null, JSON_INDENT)}
            label="Response headers"
          />
        </FormField>
        <FormField label="Log">
          <JsonBlock text={result.log || EMPTY_VALUE} label="Log" showCopyButton />
        </FormField>
      </SpaceBetween>
    </Container>
  );
}

/** Built without a capture: the console's method Test tab, backed by TestInvokeMethod. */
export function MethodTestTab({ apiId, resourceId, httpMethod, path }: MethodTestTabProps) {
  const flash = useFormFlash('apigateway-rest-api-method-test-tab');
  const testInvoke = useTestInvokeMethod(apiId, resourceId, httpMethod);
  const parameters = pathParameters(path);
  const [parameterValues, setParameterValues] = useState<Record<string, string>>({});
  const [queryString, setQueryString] = useState('');
  const [headersText, setHeadersText] = useState('');
  const [body, setBody] = useState('');
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [lastRun, setLastRun] = useState<TestRun | null>(null);

  const parsedHeaders = parseHeaderLines(headersText);
  const missingParameters = parameters.filter(({ name }) => !parameterValues[name]?.trim());

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (parsedHeaders.error || missingParameters.length > 0) return;
    const request = buildTestPath(path, parameterValues, queryString);
    testInvoke.mutate(
      {
        pathWithQueryString: request,
        ...(Object.keys(parsedHeaders.headers).length > 0
          ? { headers: parsedHeaders.headers }
          : {}),
        ...(body ? { body } : {}),
      },
      {
        onSuccess: (result) => setLastRun({ request, result }),
        onError: (error) => flash.reportFailure(error, 'Test call failed'),
      },
    );
  }

  return (
    <SpaceBetween size="l">
      <form onSubmit={submit} noValidate>
        <Container
          header={
            <Header
              variant="h2"
              description="Make a test call to your method. When you make a test call, API Gateway skips authorization and directly invokes your method."
            >
              Test method
            </Header>
          }
        >
          <SpaceBetween size="l">
            {parameters.map(({ name }) => (
              <FormField
                key={name}
                label={`{${name}}`}
                errorText={
                  hasSubmitted && !parameterValues[name]?.trim()
                    ? `Enter a value for {${name}}.`
                    : undefined
                }
              >
                <Input
                  value={parameterValues[name] ?? ''}
                  ariaLabel={`Path parameter ${name}`}
                  onChange={({ detail }) =>
                    setParameterValues((current) => ({ ...current, [name]: detail.value }))
                  }
                />
              </FormField>
            ))}
            <FormField
              label="Query strings"
              description="Enter the query string parameters to send, separated by ampersands."
            >
              <Input
                value={queryString}
                placeholder="param1=value1&param2=value2"
                ariaLabel="Query strings"
                onChange={({ detail }) => setQueryString(detail.value)}
              />
            </FormField>
            <FormField
              label="Headers"
              description="One header per line, as name:value."
              errorText={hasSubmitted ? parsedHeaders.error : undefined}
            >
              <Textarea
                value={headersText}
                placeholder={'header1:value1\nheader2:value2'}
                ariaLabel="Headers"
                onChange={({ detail }) => setHeadersText(detail.value)}
              />
            </FormField>
            <FormField label="Request body">
              <Textarea
                value={body}
                ariaLabel="Request body"
                onChange={({ detail }) => setBody(detail.value)}
              />
            </FormField>
            <Box>
              <Button variant="primary" loading={testInvoke.isPending}>
                Test
              </Button>
            </Box>
          </SpaceBetween>
        </Container>
      </form>
      {lastRun && <TestResult run={lastRun} />}
    </SpaceBetween>
  );
}
