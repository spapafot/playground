import Alert from '@cloudscape-design/components/alert';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type ReactNode } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';

import { EditFunctionForm, type UnchangedInput } from '../components/EditFunctionForm';
import { FormQueryState } from '../components/QueryState';
import { lambdaPaths, QUALIFIER_SEARCH_PARAM } from '../lambda-paths';
import { useAliases, useVersions } from '../lambda-queries';
import '../configuration/configuration.css';
import {
  useConcurrency,
  usePutProvisionedConcurrency,
  useSetRecursiveLoop,
  useSetReservedConcurrency,
  type FunctionConcurrency,
  type ProvisionedConcurrencyInput,
  type RecursiveLoop,
} from './concurrency-api';

const WHOLE_NUMBER_PATTERN = /^\d+$/;
/** Lambda keeps this much of the account limit for functions without a reservation. */
const MIN_UNRESERVED_CONCURRENCY = 100;

function backPathOf(functionName: string): string {
  return lambdaPaths.function(functionName, 'configure', 'concurrency');
}

/** Reads the settings first; the edit forms start from them. */
function WithConcurrency({
  functionName,
  children,
}: {
  functionName: string;
  children: (concurrency: FunctionConcurrency) => ReactNode;
}) {
  return (
    <FormQueryState query={useConcurrency(functionName)} resourceLabel="concurrency settings">
      {children}
    </FormQueryState>
  );
}

/** The most this function can reserve: what is free now plus what it already holds. */
function maxReservable(concurrency: FunctionConcurrency): number {
  return Math.max(
    0,
    concurrency.unreservedAccount + (concurrency.reserved ?? 0) - MIN_UNRESERVED_CONCURRENCY,
  );
}

function ConcurrencyForm({
  functionName,
  concurrency,
}: {
  functionName: string;
  concurrency: FunctionConcurrency;
}) {
  const mutation = useSetReservedConcurrency(functionName);
  const [mode, setMode] = useState(concurrency.reserved === null ? 'unreserved' : 'reserved');
  const [reserved, setReserved] = useState(String(concurrency.reserved ?? ''));
  const [isSubmitted, setIsSubmitted] = useState(false);
  const limit = maxReservable(concurrency);
  const isValid = WHOLE_NUMBER_PATTERN.test(reserved) && Number(reserved) <= limit;
  const errorText =
    isSubmitted && mode === 'reserved' && !isValid
      ? `Enter a whole number from 0 to ${limit}.`
      : undefined;

  function getInput(): number | null | undefined {
    setIsSubmitted(true);
    if (mode === 'unreserved') return null;
    return isValid ? Number(reserved) : undefined;
  }

  return (
    <EditFunctionForm
      functionName={functionName}
      title="Edit concurrency"
      backPath={backPathOf(functionName)}
      mutation={mutation}
      getInput={getInput}
      openedWith={concurrency.reserved}
    >
      <Container header={<Header variant="h2">Concurrency</Header>}>
        <SpaceBetween size="l">
          <FormField label="Unreserved account concurrency">
            {concurrency.unreservedAccount}
          </FormField>
          <RadioGroup
            ariaLabel="Concurrency"
            value={mode}
            onChange={({ detail }) => setMode(detail.value)}
            items={[
              { value: 'unreserved', label: 'Use unreserved account concurrency' },
              { value: 'reserved', label: 'Reserve concurrency' },
            ]}
          />
          {mode === 'reserved' && (
            <FormField
              label="Reserved concurrency"
              description="The number of concurrent executions that only this function can use. 0 stops every invocation."
              errorText={errorText}
            >
              <div className="lambda-narrow-input">
                <Input
                  type="number"
                  value={reserved}
                  ariaLabel="Reserved concurrency"
                  onChange={({ detail }) => setReserved(detail.value)}
                />
              </div>
            </FormField>
          )}
        </SpaceBetween>
      </Container>
    </EditFunctionForm>
  );
}

export function EditConcurrencyPage() {
  const { name: functionName = '' } = useParams();
  return (
    <WithConcurrency functionName={functionName}>
      {(concurrency) => <ConcurrencyForm functionName={functionName} concurrency={concurrency} />}
    </WithConcurrency>
  );
}

function RecursiveLoopForm({
  functionName,
  concurrency,
}: {
  functionName: string;
  concurrency: FunctionConcurrency;
}) {
  const mutation = useSetRecursiveLoop(functionName);
  const [recursiveLoop, setRecursiveLoop] = useState<RecursiveLoop>(concurrency.recursiveLoop);
  return (
    <EditFunctionForm
      functionName={functionName}
      title="Edit recursive loop detection"
      backPath={backPathOf(functionName)}
      mutation={mutation}
      getInput={() => recursiveLoop}
      openedWith={concurrency.recursiveLoop}
    >
      <Container header={<Header variant="h2">Recursive loop detection</Header>}>
        <SpaceBetween size="l">
          <RadioGroup
            ariaLabel="Recursive loops"
            value={recursiveLoop}
            onChange={({ detail }) => setRecursiveLoop(detail.value as RecursiveLoop)}
            items={[
              {
                value: 'Terminate',
                label: 'Terminate recursive loops',
                description: 'Lambda stops the function when it detects a recursive loop.',
              },
              {
                value: 'Allow',
                label: 'Allow recursive loops',
                description: 'Lambda takes no action when it detects a recursive loop.',
              },
            ]}
          />
          {recursiveLoop === 'Allow' && (
            <Alert type="warning">
              A function that invokes itself without an end keeps running until you throttle it.
            </Alert>
          )}
        </SpaceBetween>
      </Container>
    </EditFunctionForm>
  );
}

export function EditRecursiveLoopPage() {
  const { name: functionName = '' } = useParams();
  return (
    <WithConcurrency functionName={functionName}>
      {(concurrency) => <RecursiveLoopForm functionName={functionName} concurrency={concurrency} />}
    </WithConcurrency>
  );
}

function ProvisionedConcurrencyForm({
  functionName,
  concurrency,
}: {
  functionName: string;
  concurrency: FunctionConcurrency;
}) {
  const [searchParams] = useSearchParams();
  const editedQualifier = searchParams.get(QUALIFIER_SEARCH_PARAM);
  const mutation = usePutProvisionedConcurrency(functionName);
  const versions = useVersions(functionName);
  const aliases = useAliases(functionName);
  const [qualifier, setQualifier] = useState(editedQualifier ?? '');
  const editedCount = concurrency.provisioned.find(
    (item) => item.qualifier === editedQualifier,
  )?.requested;
  const [count, setCount] = useState(String(editedCount ?? ''));
  const [isSubmitted, setIsSubmitted] = useState(false);
  const isCountValid = WHOLE_NUMBER_PATTERN.test(count) && Number(count) > 0;
  const options: SelectProps.Options = [
    {
      label: 'Aliases',
      options: (aliases.data ?? [])
        .filter((alias) => alias.functionVersion !== '$LATEST')
        .map(({ name }) => ({ value: name, label: name })),
    },
    {
      label: 'Versions',
      options: (versions.data ?? []).map(({ version }) => ({ value: version, label: version })),
    },
  ].filter((group) => group.options.length > 0);

  function getInput(): ProvisionedConcurrencyInput | UnchangedInput | undefined {
    setIsSubmitted(true);
    if (!qualifier || !isCountValid) return undefined;
    if (Number(count) === editedCount) return {};
    return { qualifier, concurrentExecutions: Number(count) };
  }

  return (
    <EditFunctionForm
      functionName={functionName}
      title="Configure provisioned concurrency"
      backPath={backPathOf(functionName)}
      mutation={mutation}
      getInput={getInput}
      successMessage={`Provisioned concurrency for ${qualifier} was saved.`}
    >
      <Container header={<Header variant="h2">Provisioned concurrency</Header>}>
        <SpaceBetween size="l">
          <FormField
            label="Qualifier type and name"
            description="A published version, or an alias that points to one."
            errorText={isSubmitted && !qualifier ? 'Choose a version or an alias.' : undefined}
          >
            <Select
              selectedOption={qualifier ? { value: qualifier, label: qualifier } : null}
              options={options}
              disabled={editedQualifier !== null}
              placeholder="Choose a version or an alias"
              empty="Publish a version first"
              statusType={versions.isPending || aliases.isPending ? 'loading' : 'finished'}
              loadingText="Loading versions and aliases"
              ariaLabel="Qualifier"
              onChange={({ detail }) => setQualifier(detail.selectedOption.value ?? '')}
            />
          </FormField>
          <FormField
            label="Provisioned concurrency"
            description={`Up to ${maxReservable(concurrency)} available.`}
            errorText={isSubmitted && !isCountValid ? 'Enter a whole number above 0.' : undefined}
          >
            <div className="lambda-narrow-input">
              <Input
                type="number"
                value={count}
                ariaLabel="Provisioned concurrency"
                onChange={({ detail }) => setCount(detail.value)}
              />
            </div>
          </FormField>
        </SpaceBetween>
      </Container>
    </EditFunctionForm>
  );
}

export function EditProvisionedConcurrencyPage() {
  const { name: functionName = '' } = useParams();
  return (
    <WithConcurrency functionName={functionName}>
      {(concurrency) => (
        <ProvisionedConcurrencyForm functionName={functionName} concurrency={concurrency} />
      )}
    </WithConcurrency>
  );
}
