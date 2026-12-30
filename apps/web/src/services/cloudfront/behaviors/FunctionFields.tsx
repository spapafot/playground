import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Grid from '@cloudscape-design/components/grid';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { ReactNode } from 'react';

import { InfoLink } from '../../../components/InfoLink';
import type { FunctionField } from '../cloudfront-types';
import { useFunctions } from '../functions/function-queries';
import { UNPUBLISHED } from '../functions/function-format';
import type { BehaviorFieldsProps } from './BehaviorFields';
import {
  EVENT_LABELS,
  FUNCTION_FIELDS,
  FUNCTION_KIND_LABELS,
  type FunctionChoice,
  functionNameOf,
  isViewerEvent,
} from './function-choice';

const COLUMNS = [{ colspan: 2 }, { colspan: 4 }, { colspan: 4 }, { colspan: 2 }];

/** The parts of a request that have a body to pass on. */
const REQUEST_EVENTS: readonly FunctionField[] = ['viewerRequestFunction', 'originRequestFunction'];

function Row({ children }: { children: ReactNode }) {
  return <Grid gridDefinition={COLUMNS}>{children}</Grid>;
}

interface FunctionSelectProps {
  arn: string;
  ariaLabel: string;
  onChange: (arn: string) => void;
}

/** The published functions. Others can't be associated. */
function FunctionSelect({ arn, ariaLabel, onChange }: FunctionSelectProps) {
  const query = useFunctions();
  const options = (query.data ?? [])
    .filter(({ status }) => status !== UNPUBLISHED)
    .map((edgeFunction) => ({
      value: edgeFunction.arn,
      label: edgeFunction.name,
      description: edgeFunction.description || undefined,
    }));
  return (
    <Select
      selectedOption={arn ? { value: arn, label: functionNameOf(arn) } : null}
      options={options}
      placeholder="Choose a function"
      ariaLabel={ariaLabel}
      filteringType="auto"
      statusType={query.isPending ? 'loading' : query.isError ? 'error' : 'finished'}
      loadingText="Loading functions"
      errorText="The functions could not be loaded."
      recoveryText="Retry"
      onLoadItems={() => query.isError && void query.refetch()}
      empty="No published functions"
      onChange={({ detail }) => onChange(detail.selectedOption.value ?? '')}
    />
  );
}

/** The function of each of the four events. */
export function FunctionFields({ values, errors, onChange }: BehaviorFieldsProps) {
  const kindOptions = (field: FunctionField) =>
    (Object.keys(FUNCTION_KIND_LABELS) as FunctionChoice['kind'][])
      .filter((kind) => kind !== 'cloudfront-function' || isViewerEvent(field))
      .map((kind) => ({ value: kind, label: FUNCTION_KIND_LABELS[kind] }));
  const hasOriginFunction = FUNCTION_FIELDS.some(
    (field) => !isViewerEvent(field) && values[field].kind !== 'none',
  );

  return (
    <Container
      header={
        <Header
          variant="h2"
          info={<InfoLink topic="Function associations" />}
          description="Choose an edge function to associate with this cache behavior, and the CloudFront event that invokes the function."
        >
          Function associations - <i>optional</i>
        </Header>
      }
    >
      <SpaceBetween size="xs">
        <Row>
          <div />
          <Box fontWeight="bold">Function type</Box>
          <Box fontWeight="bold">Function ARN / Name</Box>
          <Box fontWeight="bold">Include body</Box>
        </Row>
        {FUNCTION_FIELDS.map((field) => {
          const choice = values[field];
          const { kind, arn } = choice;
          const event = EVENT_LABELS[field];
          const change = (changes: Partial<FunctionChoice>) =>
            onChange({ [field]: { ...choice, ...changes } });
          return (
            <Row key={field}>
              <Box fontWeight="bold">{event}</Box>
              <Select
                selectedOption={{ value: kind, label: FUNCTION_KIND_LABELS[kind] }}
                options={kindOptions(field)}
                ariaLabel={`Function type of ${event}`}
                // The ARN of one kind is none of the other
                onChange={({ detail }) =>
                  onChange({
                    [field]: {
                      kind: detail.selectedOption.value as FunctionChoice['kind'],
                      arn: '',
                      includesBody: false,
                    },
                  })
                }
              />
              <FormField errorText={errors[field]}>
                {kind === 'cloudfront-function' && (
                  <FunctionSelect
                    arn={arn}
                    ariaLabel={`Function of ${event}`}
                    onChange={(newArn) => change({ arn: newArn })}
                  />
                )}
                {kind === 'lambda' && (
                  <Input
                    value={arn}
                    placeholder="Lambda function ARN"
                    ariaLabel={`Lambda function ARN of ${event}`}
                    onChange={({ detail }) => change({ arn: detail.value })}
                  />
                )}
              </FormField>
              {kind === 'lambda' && REQUEST_EVENTS.includes(field) ? (
                <Checkbox
                  checked={choice.includesBody}
                  ariaLabel={`Include body of ${event}`}
                  onChange={({ detail }) => change({ includesBody: detail.checked })}
                />
              ) : (
                <div />
              )}
            </Row>
          );
        })}
        {hasOriginFunction && (
          <Alert type="info">
            The emulator keeps the functions of the origin events, but doesn&apos;t run them. On
            AWS, they run before and after each request to the origin.
          </Alert>
        )}
      </SpaceBetween>
    </Container>
  );
}
