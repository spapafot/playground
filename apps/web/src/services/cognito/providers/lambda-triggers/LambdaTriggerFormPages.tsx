import Alert from '@cloudscape-design/components/alert';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Link from '@cloudscape-design/components/link';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';
import { type FormEvent, type ReactElement, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../../api/client';
import { FormActions } from '../../../../components/FormActions';
import { InfoLink } from '../../../../components/InfoLink';
import { LoadingState } from '../../../../components/LoadingState';
import { NotFoundState } from '../../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../../config';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { useUserPool } from '../../cognito-queries';
import type { UserPoolDetail, UserPoolTier } from '../../cognito-types';
import { PoolNotFoundState } from '../../components/PoolNotFoundState';
import { lambdaPagePaths, providersPaths } from '../providers-paths';
import { useSetLambdaTrigger } from '../providers-queries';
import type { EditableTrigger, TriggerEventVersion } from '../providers-types';
import { EmulatorTriggerNote } from './ExtensionsPage';
import { LambdaFunctionSelect } from './LambdaFunctionSelect';
import {
  DEFAULT_TRIGGER_VERSION,
  isEditableTrigger,
  isVersionAvailable,
  toTriggerRows,
  TRIGGER_CATEGORIES,
  TRIGGER_DESCRIPTIONS,
  TRIGGER_EVENT_VERSIONS,
  TRIGGER_LABELS,
  type TriggerCategory,
  VERSION_DESCRIPTIONS,
  VERSION_LABELS,
} from './lambda-trigger-options';

const TOKEN_TRIGGER: EditableTrigger = 'PreTokenGeneration';

interface TriggerFormState {
  trigger: EditableTrigger;
  lambdaArn: string;
  lambdaVersion: TriggerEventVersion;
}

function categoryOf(trigger: EditableTrigger): TriggerCategory | undefined {
  return TRIGGER_CATEGORIES.find((category) => category.triggers.includes(trigger));
}

function TriggerTypeFields({
  categories,
  trigger,
  onChange,
}: {
  categories: readonly TriggerCategory[];
  trigger: EditableTrigger;
  onChange: (trigger: EditableTrigger) => void;
}) {
  // From the offered categories: on Add they hold only the triggers the pool does not have
  const category = categories.find((item) => item.triggers.includes(trigger));
  return (
    <SpaceBetween size="l">
      <FormField label="Trigger type">
        <Tiles
          value={category?.id ?? null}
          ariaLabel="Trigger type"
          columns={3}
          items={categories.map((item) => ({
            value: item.id,
            label: item.label,
            description: item.triggers.map((member) => TRIGGER_LABELS[member]).join(', '),
          }))}
          onChange={({ detail }) => {
            const chosen = categories.find((item) => item.id === detail.value);
            if (chosen?.triggers[0]) onChange(chosen.triggers[0]);
          }}
        />
      </FormField>
      {category && (
        <FormField label={category.label}>
          <RadioGroup
            value={trigger}
            items={category.triggers.map((member) => ({
              value: member,
              label: `${TRIGGER_LABELS[member]} trigger`,
              description: TRIGGER_DESCRIPTIONS[member],
            }))}
            onChange={({ detail }) => {
              if (isEditableTrigger(detail.value)) onChange(detail.value);
            }}
          />
        </FormField>
      )}
    </SpaceBetween>
  );
}

function VersionField({
  value,
  tier,
  onChange,
}: {
  value: TriggerEventVersion;
  tier: UserPoolTier;
  onChange: (version: TriggerEventVersion) => void;
}) {
  return (
    <FormField
      label="Trigger event version"
      description="The event that Cognito sends to the function, and what the function can change in the tokens."
    >
      <RadioGroup
        value={value}
        items={TRIGGER_EVENT_VERSIONS.map((version) => {
          const isAvailable = isVersionAvailable(version, tier);
          return {
            value: version,
            label: VERSION_LABELS[version],
            description: isAvailable
              ? VERSION_DESCRIPTIONS[version]
              : 'Needs the Essentials or Plus feature plan.',
            disabled: !isAvailable,
          };
        })}
        onChange={({ detail }) => onChange(detail.value as TriggerEventVersion)}
      />
    </FormField>
  );
}

interface LambdaTriggerFormProps {
  pool: UserPoolDetail;
  mode: 'create' | 'edit';
  initialState: TriggerFormState;
  /** Add offers only the triggers the pool does not have yet. */
  categories: readonly TriggerCategory[];
}

/** Add Lambda trigger and Edit Lambda trigger (built without a capture). */
function LambdaTriggerForm({ pool, mode, initialState, categories }: LambdaTriggerFormProps) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const setTrigger = useSetLambdaTrigger(pool.id);
  const [state, setState] = useState(initialState);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const isEdit = mode === 'edit';
  const functionError = hasSubmitted && !state.lambdaArn ? 'Choose a Lambda function.' : undefined;
  const extensionsPath = providersPaths.extensions(pool.id);
  const label = TRIGGER_LABELS[state.trigger];
  const title = isEdit ? 'Edit Lambda trigger' : 'Add Lambda trigger';

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (!state.lambdaArn) return;
    const attachment = {
      lambdaArn: state.lambdaArn,
      ...(state.trigger === TOKEN_TRIGGER ? { lambdaVersion: state.lambdaVersion } : {}),
    };
    setTrigger.mutate(
      { trigger: state.trigger, attachment },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `${label} Lambda trigger ${isEdit ? 'updated' : 'added'}.`,
          });
          navigate(extensionsPath);
        },
        onError: (error) =>
          reportError(error, `Failed to ${isEdit ? 'update' : 'add'} the ${label} Lambda trigger`),
      },
    );
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={
          <Header variant="h1" info={<InfoLink topic={title} />}>
            {title}
          </Header>
        }
        actions={
          <FormActions
            submitLabel={isEdit ? 'Save changes' : 'Add Lambda trigger'}
            isSubmitting={setTrigger.isPending}
            onCancel={() => navigate(extensionsPath)}
          />
        }
      >
        <SpaceBetween size="l">
          <EmulatorTriggerNote />
          <Container header={<Header variant="h2">Lambda trigger</Header>}>
            {isEdit ? (
              <KeyValuePairs
                columns={2}
                items={[
                  { label: 'Trigger type', value: categoryOf(state.trigger)?.label ?? EMPTY_VALUE },
                  { label: 'Lambda trigger', value: label },
                ]}
              />
            ) : (
              <TriggerTypeFields
                categories={categories}
                trigger={state.trigger}
                onChange={(trigger) => setState((current) => ({ ...current, trigger }))}
              />
            )}
          </Container>
          <Container header={<Header variant="h2">Lambda function</Header>}>
            <SpaceBetween size="l">
              <FormField
                label="Assign Lambda function"
                description={`Choose the function that Cognito invokes for the ${label} trigger.`}
                constraintText={
                  <>
                    Need a new function?{' '}
                    <Link external href={lambdaPagePaths.createFunction}>
                      Create Lambda function
                    </Link>
                  </>
                }
                errorText={functionError}
              >
                <LambdaFunctionSelect
                  value={state.lambdaArn}
                  invalid={Boolean(functionError)}
                  onChange={(lambdaArn) => setState((current) => ({ ...current, lambdaArn }))}
                />
              </FormField>
              {state.trigger === TOKEN_TRIGGER && (
                <VersionField
                  value={state.lambdaVersion}
                  tier={pool.tier}
                  onChange={(lambdaVersion) =>
                    setState((current) => ({ ...current, lambdaVersion }))
                  }
                />
              )}
            </SpaceBetween>
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}

type PoolState = { pool: UserPoolDetail; element: null } | { pool: null; element: ReactElement };

/** The pool the trigger pages need, or what to show until it is there. */
function usePoolState(poolId: string): PoolState {
  const userPool = useUserPool(poolId);
  if (isNotFound(userPool.error))
    return { pool: null, element: <PoolNotFoundState poolId={poolId} /> };
  if (userPool.error) {
    return {
      pool: null,
      element: (
        <ResourceErrorAlert
          error={userPool.error}
          resourceLabel="user pool"
          onRetry={() => void userPool.refetch()}
        />
      ),
    };
  }
  if (!userPool.data) {
    return { pool: null, element: <LoadingState text="Loading Lambda triggers" /> };
  }
  return { pool: userPool.data, element: null };
}

export function AddLambdaTriggerPage() {
  const { poolId = '' } = useParams();
  const { element, pool } = usePoolState(poolId);
  if (!pool) return element;

  const attached = new Set<string>(toTriggerRows(pool.lambdaTriggers).map((row) => row.trigger));
  const categories = TRIGGER_CATEGORIES.map((category) => ({
    ...category,
    triggers: category.triggers.filter((trigger) => !attached.has(trigger)),
  })).filter((category) => category.triggers.length > 0);
  const [firstTrigger] = categories[0]?.triggers ?? [];

  if (!firstTrigger) {
    return (
      <Alert type="info" header="Every Lambda trigger is attached">
        This user pool already has every Lambda trigger Playground can add. Edit or delete one on
        the Extensions page.
      </Alert>
    );
  }
  return (
    <LambdaTriggerForm
      pool={pool}
      mode="create"
      categories={categories}
      initialState={{
        trigger: firstTrigger,
        lambdaArn: '',
        lambdaVersion: DEFAULT_TRIGGER_VERSION,
      }}
    />
  );
}

export function EditLambdaTriggerPage() {
  const { poolId = '', trigger = '' } = useParams();
  const { element, pool } = usePoolState(poolId);
  if (!pool) return element;

  const row = toTriggerRows(pool.lambdaTriggers).find((current) => current.trigger === trigger);
  if (!row || !isEditableTrigger(row.trigger)) {
    return (
      <NotFoundState
        title="Lambda trigger not found"
        message={`The user pool has no ${trigger} Lambda trigger that Playground can edit.`}
        backHref={providersPaths.extensions(poolId)}
        backText="Go to Extensions"
      />
    );
  }
  return (
    <LambdaTriggerForm
      pool={pool}
      mode="edit"
      categories={TRIGGER_CATEGORIES}
      initialState={{
        trigger: row.trigger,
        lambdaArn: row.lambdaArn,
        lambdaVersion: row.lambdaVersion ?? DEFAULT_TRIGGER_VERSION,
      }}
    />
  );
}
