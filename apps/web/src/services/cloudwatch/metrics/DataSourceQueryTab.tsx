import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { ApiError } from '../../../api/client';
import { LambdaFunctionField } from '../../../components/LambdaFunctionField';
import { useReportError } from '../../../shell/notifications';
import { allowDataSourceQueries } from './data-source-access';
import {
  argumentError,
  lambdaExpression,
  type ArgumentType,
  type DataSourceArgument,
} from './graph-expressions';
import {
  DEFAULT_PERIOD_SECONDS,
  GRAPH_PERIODS,
  periodOption,
  periodOptions,
} from './metrics-format';

const TYPE_OPTIONS: { value: ArgumentType; label: string }[] = [
  { value: 'string', label: 'String' },
  { value: 'number', label: 'Number' },
  { value: 'boolean', label: 'Boolean' },
];
const BOOLEAN_OPTIONS = [
  { value: 'true', label: 'true' },
  { value: 'false', label: 'false' },
];
/** GetMetricData takes expressions of up to 2,048 characters. */
const MAX_EXPRESSION_LENGTH = 2048;

export interface DataSourceQuery {
  expression: string;
  label: string;
  period: number;
}

interface DataSourceQueryTabProps {
  onAdd: (query: DataSourceQuery) => void;
}

function toApiError(error: unknown): ApiError {
  return error instanceof ApiError
    ? error
    : new ApiError(0, 'UNKNOWN_ERROR', error instanceof Error ? error.message : String(error));
}

function isArgumentType(value: string | undefined): value is ArgumentType {
  return value === 'string' || value === 'number' || value === 'boolean';
}

/**
 * The Multi source query tab (built without a capture): a Lambda function as a custom data
 * source, queried with LAMBDA('function', arguments...). Before graphing, Playground adds the
 * policy statement that lets CloudWatch invoke the function.
 */
export function DataSourceQueryTab({ onAdd }: DataSourceQueryTabProps) {
  const reportError = useReportError();
  const [functionName, setFunctionName] = useState('');
  const [argumentsList, setArgumentsList] = useState<DataSourceArgument[]>([]);
  const [label, setLabel] = useState('');
  const [period, setPeriod] = useState(DEFAULT_PERIOD_SECONDS);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [isAdding, setIsAdding] = useState(false);
  const functionError =
    isSubmitted && functionName.trim() === '' ? 'Choose a Lambda function.' : undefined;
  const expression = lambdaExpression(functionName, argumentsList);
  const lengthError =
    expression.length > MAX_EXPRESSION_LENGTH
      ? `The query can have up to ${MAX_EXPRESSION_LENGTH.toLocaleString('en-US')} characters.`
      : undefined;

  function changeArgument(index: number, changes: Partial<DataSourceArgument>): void {
    setArgumentsList(
      argumentsList.map((argument, itemIndex) =>
        itemIndex === index ? { ...argument, ...changes } : argument,
      ),
    );
  }

  async function graphQuery(): Promise<void> {
    setIsSubmitted(true);
    if (functionName.trim() === '' || lengthError) return;
    if (argumentsList.some((argument) => argumentError(argument) !== undefined)) return;
    setIsAdding(true);
    try {
      await allowDataSourceQueries(functionName.trim());
      onAdd({ expression, label: label.trim(), period });
    } catch (error) {
      reportError(toApiError(error), 'The function could not be set up as a data source');
    } finally {
      setIsAdding(false);
    }
  }

  return (
    <SpaceBetween size="l">
      <Box variant="p" color="text-body-secondary">
        Graph data from a Lambda function. CloudWatch invokes it with the time range, the period and
        the arguments, and graphs the timestamps and values it returns. Playground adds the policy
        statement that lets CloudWatch invoke the function.
      </Box>
      <ColumnLayout columns={2}>
        <LambdaFunctionField
          value={functionName}
          onChange={setFunctionName}
          valueAs="name"
          label="Data source"
          description="The Lambda function that returns the data."
          ariaLabel="Data source function"
          errorText={functionError}
        />
        <FormField label="Period">
          <Select
            selectedOption={periodOption(period)}
            options={periodOptions(GRAPH_PERIODS)}
            ariaLabel="Data source period"
            onChange={({ detail }) => setPeriod(Number(detail.selectedOption.value))}
          />
        </FormField>
      </ColumnLayout>
      <FormField
        label={
          <>
            Arguments - <i>optional</i>
          </>
        }
        description="Passed to the function in order, with their types."
      >
        <AttributeEditor
          items={argumentsList}
          addButtonText="Add argument"
          removeButtonText="Remove"
          empty="No arguments."
          onAddButtonClick={() =>
            setArgumentsList([...argumentsList, { type: 'string', value: '' }])
          }
          onRemoveButtonClick={({ detail }) =>
            setArgumentsList(argumentsList.filter((_, index) => index !== detail.itemIndex))
          }
          definition={[
            {
              label: 'Type',
              control: (argument, index) => (
                <Select
                  selectedOption={
                    TYPE_OPTIONS.find((option) => option.value === argument.type) ?? null
                  }
                  options={TYPE_OPTIONS}
                  ariaLabel={`Type of argument ${index + 1}`}
                  onChange={({ detail }) => {
                    const type = detail.selectedOption.value;
                    if (!isArgumentType(type)) return;
                    changeArgument(index, { type, value: type === 'boolean' ? 'true' : '' });
                  }}
                />
              ),
            },
            {
              label: 'Value',
              control: (argument, index) =>
                argument.type === 'boolean' ? (
                  <Select
                    selectedOption={{ value: argument.value, label: argument.value }}
                    options={BOOLEAN_OPTIONS}
                    ariaLabel={`Value of argument ${index + 1}`}
                    onChange={({ detail }) =>
                      changeArgument(index, { value: detail.selectedOption.value ?? 'true' })
                    }
                  />
                ) : (
                  <Input
                    value={argument.value}
                    ariaLabel={`Value of argument ${index + 1}`}
                    inputMode={argument.type === 'number' ? 'decimal' : undefined}
                    onChange={({ detail }) => changeArgument(index, { value: detail.value })}
                  />
                ),
              errorText: (argument) => (isSubmitted ? argumentError(argument) : undefined),
            },
          ]}
        />
      </FormField>
      <FormField
        label={
          <>
            Label - <i>optional</i>
          </>
        }
        description="The function's own labels are used when this is empty."
      >
        <Input
          value={label}
          ariaLabel="Data source label"
          onChange={({ detail }) => setLabel(detail.value)}
        />
      </FormField>
      <FormField label="Query" errorText={isSubmitted ? lengthError : undefined}>
        <Box variant="code">{functionName.trim() === '' ? '-' : expression}</Box>
      </FormField>
      <Box>
        <Button variant="primary" loading={isAdding} onClick={() => void graphQuery()}>
          Graph query
        </Button>
      </Box>
    </SpaceBetween>
  );
}
