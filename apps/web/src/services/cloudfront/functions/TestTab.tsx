import Alert from '@cloudscape-design/components/alert';
import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Badge from '@cloudscape-design/components/badge';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { UseMutationResult } from '@tanstack/react-query';
import { useRef, useState } from 'react';

import type { ApiError } from '../../../api/client';
import { DialogError } from '../../../components/DialogError';
import { dialogFailure } from '../../../components/dialog-failure';
import { focusInvalidField } from '../../../components/focus-invalid-field';
import { InfoLink } from '../../../components/InfoLink';
import { JsonBlock } from '../../../components/JsonBlock';
import { JsonEditor } from '../../../components/JsonEditor';
import type { FunctionStage, FunctionTest, FunctionTestResult } from '../cloudfront-types';
import { STAGE_LABELS } from './function-format';
import { StoredCodeAlert } from './StoredCodeAlert';
import {
  EVENT_TYPE_LABELS,
  eventJsonError,
  fromEventJson,
  HTTP_METHODS,
  type NameValue,
  type TestErrors,
  type TestEventType,
  type TestEventValues,
  type TestForm,
  toEventJson,
  validateTestEvent,
} from './test-event';
import type { CodeDraft } from './use-code-draft';

const EVENT_EDITOR_HEIGHT_PX = 360;
/** From here on, a function comes close to the time that CloudFront gives it. */
const HIGH_UTILIZATION = 71;

function formatJson(text: string): string {
  try {
    return JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    return text;
  }
}

function Result({ result, stage }: { result: FunctionTestResult; stage: FunctionStage }) {
  const { output, errorMessage, logs, computeUtilization } = result;
  return (
    <Alert type={errorMessage ? 'error' : 'success'} statusIconAriaLabel="Result of the test">
      <SpaceBetween size="m">
        <KeyValuePairs
          columns={3}
          items={[
            { label: 'Status', value: errorMessage ? 'Failed' : 'Success' },
            { label: 'Stage', value: stage },
            {
              label: 'Compute Utilization',
              info: <InfoLink topic="Compute utilization" />,
              value:
                computeUtilization === null ? (
                  '-'
                ) : (
                  <Badge color={computeUtilization < HIGH_UTILIZATION ? 'green' : 'red'}>
                    {computeUtilization}
                  </Badge>
                ),
            },
          ]}
        />
        {errorMessage ? (
          <div>
            <Box variant="h3">Error</Box>
            <JsonBlock text={errorMessage} label="Error" />
          </div>
        ) : (
          <div>
            <Header variant="h3" info={<InfoLink topic="Function output" />}>
              Output
            </Header>
            <JsonBlock text={formatJson(output)} label="Output" />
          </div>
        )}
        <div>
          <Box variant="h3">Execution logs</Box>
          {logs.length > 0 ? (
            <JsonBlock text={logs.join('\n')} label="Execution logs" />
          ) : (
            <Alert type="info">
              <i>(Logs are only generated for console.log statements in your function code.)</i>
            </Alert>
          )}
        </div>
      </SpaceBetween>
    </Alert>
  );
}

interface NameValueFieldProps {
  label: string;
  /** For the buttons, for example "header". */
  noun: string;
  rows: NameValue[];
  error?: string;
  onChange: (rows: NameValue[]) => void;
}

function NameValueField({ label, noun, rows, error, onChange }: NameValueFieldProps) {
  const update = (index: number, changes: Partial<NameValue>) =>
    onChange(rows.map((row, place) => (place === index ? { ...row, ...changes } : row)));
  return (
    <FormField
      label={
        <span>
          {label} - <i>optional</i>
        </span>
      }
      errorText={error}
      stretch
    >
      <AttributeEditor
        items={rows}
        addButtonText={`Add ${noun}`}
        removeButtonText="Remove"
        onAddButtonClick={() => onChange([...rows, { name: '', value: '' }])}
        onRemoveButtonClick={({ detail }) =>
          onChange(rows.filter((_row, index) => index !== detail.itemIndex))
        }
        definition={[
          {
            label: 'Name',
            control: ({ name }, index) => (
              <Input
                value={name}
                ariaLabel={`Name of ${noun} ${index + 1}`}
                onChange={({ detail }) => update(index, { name: detail.value })}
              />
            ),
          },
          {
            label: 'Value',
            control: ({ value }, index) => (
              <Input
                value={value}
                ariaLabel={`Value of ${noun} ${index + 1}`}
                onChange={({ detail }) => update(index, { value: detail.value })}
              />
            ),
          },
        ]}
      />
    </FormField>
  );
}

interface EventFieldsProps {
  values: TestEventValues;
  errors: TestErrors;
  onChange: (changes: Partial<TestEventValues>) => void;
}

function EventFields({ values, errors, onChange }: EventFieldsProps) {
  return (
    <SpaceBetween size="l">
      <Header variant="h3">Request</Header>
      <FormField label="HTTP method">
        <Select
          selectedOption={{ value: values.method }}
          options={HTTP_METHODS.map((value) => ({ value }))}
          onChange={({ detail }) => onChange({ method: detail.selectedOption.value })}
        />
      </FormField>
      <FormField label="URL path" errorText={errors.path}>
        <Input value={values.path} onChange={({ detail }) => onChange({ path: detail.value })} />
      </FormField>
      <FormField label="IP address" errorText={errors.ip}>
        <Input
          value={values.ip}
          placeholder="127.0.0.1"
          onChange={({ detail }) => onChange({ ip: detail.value })}
        />
      </FormField>
      <NameValueField
        label="Headers"
        noun="header"
        rows={values.headers}
        error={errors.headers}
        onChange={(headers) => onChange({ headers })}
      />
      <NameValueField
        label="Cookies"
        noun="cookie"
        rows={values.cookies}
        error={errors.cookies}
        onChange={(cookies) => onChange({ cookies })}
      />
      <NameValueField
        label="Query strings"
        noun="query string"
        rows={values.queryStrings}
        error={errors.queryStrings}
        onChange={(queryStrings) => onChange({ queryStrings })}
      />
      {values.eventType === 'viewer-response' && (
        <SpaceBetween size="l">
          <Header variant="h3">Response</Header>
          <FormField label="Status code" errorText={errors.statusCode}>
            <Input
              value={values.statusCode}
              inputMode="numeric"
              onChange={({ detail }) => onChange({ statusCode: detail.value })}
            />
          </FormField>
          <NameValueField
            label="Response headers"
            noun="response header"
            rows={values.responseHeaders}
            error={errors.responseHeaders}
            onChange={(responseHeaders) => onChange({ responseHeaders })}
          />
          <NameValueField
            label="Response cookies"
            noun="response cookie"
            rows={values.responseCookies}
            error={errors.responseCookies}
            onChange={(responseCookies) => onChange({ responseCookies })}
          />
        </SpaceBetween>
      )}
    </SpaceBetween>
  );
}

interface TestTabProps {
  isPublished: boolean;
  draft: CodeDraft;
  form: TestForm;
  onFormChange: (form: TestForm) => void;
  /** Belongs to the page, so another tab doesn't lose the result. */
  test: UseMutationResult<FunctionTestResult, ApiError, FunctionTest>;
}

export function TestTab({ isPublished, draft, form, onFormChange, test }: TestTabProps) {
  const fieldsRef = useRef<HTMLDivElement>(null);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const { stage, values, json } = form;
  const errors = json === null ? validateTestEvent(values) : {};
  const jsonError = json === null ? undefined : eventJsonError(json);
  const changeValues = (changes: Partial<TestEventValues>) =>
    onFormChange({ ...form, values: { ...values, ...changes } });
  const failure = dialogFailure(test.error, 'Failed to run the test');
  const editedValues = json === null ? null : fromEventJson(json);

  function run(): void {
    setHasSubmitted(true);
    if (jsonError || Object.keys(errors).length > 0) {
      if (fieldsRef.current) focusInvalidField(fieldsRef.current);
      return;
    }
    test.mutate({ stage, event: json ?? toEventJson(values) });
  }

  return (
    <Container
      header={
        <Header
          variant="h2"
          info={<InfoLink topic="Test configuration" />}
          description="Define event fields to test against your function."
        >
          Test configuration
        </Header>
      }
    >
      <SpaceBetween size="l">
        {draft.isUnsaved && stage === 'DEVELOPMENT' && (
          <Alert type="warning">
            The code has changes that aren&apos;t saved. The test runs the saved code.
          </Alert>
        )}
        {draft.newStoredCode !== null && stage === 'DEVELOPMENT' && (
          <StoredCodeAlert storedCode={draft.newStoredCode}>
            It isn&apos;t the code that the Build tab showed you. The test runs this code:
          </StoredCodeAlert>
        )}
        <div ref={fieldsRef}>
          <SpaceBetween size="l">
            {json === null && (
              <FormField label="Event Type">
                <Select
                  selectedOption={{
                    value: values.eventType,
                    label: EVENT_TYPE_LABELS[values.eventType],
                  }}
                  options={Object.entries(EVENT_TYPE_LABELS).map(([value, label]) => ({
                    value,
                    label,
                  }))}
                  onChange={({ detail }) =>
                    changeValues({ eventType: detail.selectedOption.value as TestEventType })
                  }
                />
              </FormField>
            )}
            <FormField label="Stage">
              <Select
                selectedOption={{ value: stage, label: STAGE_LABELS[stage] }}
                options={[
                  { value: 'DEVELOPMENT', label: STAGE_LABELS.DEVELOPMENT },
                  {
                    value: 'LIVE',
                    label: STAGE_LABELS.LIVE,
                    disabled: !isPublished,
                    disabledReason: 'The function is not published yet.',
                  },
                ]}
                onChange={({ detail }) =>
                  onFormChange({ ...form, stage: detail.selectedOption.value as FunctionStage })
                }
              />
            </FormField>
            {json === null ? (
              <EventFields
                values={values}
                errors={hasSubmitted ? errors : {}}
                onChange={changeValues}
              />
            ) : (
              <FormField label="Event JSON" stretch>
                <JsonEditor
                  value={json}
                  ariaLabel="Event JSON"
                  height={EVENT_EDITOR_HEIGHT_PX}
                  errorText={jsonError}
                  onChange={(text) => onFormChange({ ...form, json: text })}
                />
              </FormField>
            )}
          </SpaceBetween>
        </div>
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            {json === null ? (
              <Button onClick={() => onFormChange({ ...form, json: toEventJson(values) })}>
                Edit event JSON
              </Button>
            ) : (
              <Button
                disabled={!editedValues}
                disabledReason="The event has parts that no field shows."
                onClick={() =>
                  editedValues && onFormChange({ ...form, values: editedValues, json: null })
                }
              >
                Edit event fields
              </Button>
            )}
            <Button variant="primary" loading={test.isPending} onClick={run}>
              Run test
            </Button>
          </SpaceBetween>
        </Box>
        {failure && <DialogError error={failure} />}
        {test.data && <Result result={test.data} stage={test.variables.stage} />}
      </SpaceBetween>
    </Container>
  );
}
