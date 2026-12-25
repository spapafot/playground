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
import { type FormEvent, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isChangedSinceOpened } from '../../../../api/client';
import { saveFailure, useLoadedState } from '../../../../api/use-loaded-state';
import { ChangedElsewhereAlert } from '../../../../components/ChangedElsewhereAlert';
import { DialogError } from '../../../../components/DialogError';
import { FormActions } from '../../../../components/FormActions';
import { InfoLink } from '../../../../components/InfoLink';
import { KmsKeyField } from '../../../../components/KmsKeyField';
import { NotFoundState } from '../../../../components/NotFoundState';
import { EMPTY_VALUE } from '../../../../config';
import { useNotifications } from '../../../../shell/notifications';
import { cognitoKeys, useUserPool } from '../../cognito-queries';
import type { UserPoolDetail, UserPoolTier } from '../../cognito-types';
import { PoolNotFoundState } from '../../components/PoolNotFoundState';
import { changesSince } from '../../changes-since';
import { EditFormLoader } from '../../EditFormLoader';
import { lambdaPagePaths, providersPaths } from '../providers-paths';
import { useSetLambdaTrigger } from '../providers-queries';
import type { LambdaTriggerName, TriggerEventVersion } from '../providers-types';
import { KeptPermissionNote } from './KeptPermissionNote';
import { LambdaFunctionSelect } from './LambdaFunctionSelect';
import {
  DEFAULT_TRIGGER_VERSION,
  isCustomSender,
  isLambdaTrigger,
  isVersionAvailable,
  membersOfTrigger,
  toTriggerRows,
  TRIGGER_CATEGORIES,
  TRIGGER_DESCRIPTIONS,
  TRIGGER_EVENT_VERSIONS,
  TRIGGER_LABELS,
  type TriggerCategory,
  VERSION_DESCRIPTIONS,
  VERSION_LABELS,
} from './lambda-trigger-options';

const TOKEN_TRIGGER: LambdaTriggerName = 'PreTokenGeneration';

interface TriggerFormState {
  trigger: LambdaTriggerName;
  lambdaArn: string;
  lambdaVersion: TriggerEventVersion;
  /** For the custom senders only. */
  kmsKeyArn: string;
}

const KMS_ARN_PATTERN = /^arn:[^:]+:kms:[^:]+:\d{12}:(key|alias)\/[\w/-]+$/;

function validateKmsKeyArn(arn: string): string | undefined {
  if (arn === '') return 'Choose a KMS key.';
  return KMS_ARN_PATTERN.test(arn) ? undefined : 'Choose a key or enter its ARN.';
}

function categoryOf(trigger: LambdaTriggerName): TriggerCategory | undefined {
  return TRIGGER_CATEGORIES.find((category) => category.triggers.includes(trigger));
}

function TriggerTypeFields({
  categories,
  trigger,
  onChange,
}: {
  categories: readonly TriggerCategory[];
  trigger: LambdaTriggerName;
  onChange: (trigger: LambdaTriggerName) => void;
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
              if (isLambdaTrigger(detail.value)) onChange(detail.value);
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
  const setTrigger = useSetLambdaTrigger(pool.id);
  const loaded = useLoadedState(cognitoKeys.userPool(pool.id), pool);
  const [state, setState] = useState(initialState);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const isEdit = mode === 'edit';
  const functionError = hasSubmitted && !state.lambdaArn ? 'Choose a Lambda function.' : undefined;
  const isSender = isCustomSender(state.trigger);
  const kmsKeyArn = state.kmsKeyArn.trim();
  // A stored key passes as it is
  const isStoredKey = kmsKeyArn !== '' && kmsKeyArn === initialState.kmsKeyArn;
  const keyError = isSender && !isStoredKey ? validateKmsKeyArn(kmsKeyArn) : undefined;
  const extensionsPath = providersPaths.extensions(pool.id);
  const label = TRIGGER_LABELS[state.trigger];
  const title = isEdit ? 'Edit Lambda trigger' : 'Add Lambda trigger';
  const failure = saveFailure(
    setTrigger.error,
    `Failed to ${isEdit ? 'update' : 'add'} the ${label} Lambda trigger`,
  );

  // On Add, the user can go on to another trigger
  const isRefused =
    isChangedSinceOpened(setTrigger.error) && setTrigger.variables?.trigger === state.trigger;

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (!state.lambdaArn || keyError) return;
    if (isEdit && !changesSince(initialState, state)) {
      navigate(extensionsPath);
      return;
    }
    const attachment = {
      lambdaArn: state.lambdaArn,
      ...(state.trigger === TOKEN_TRIGGER ? { lambdaVersion: state.lambdaVersion } : {}),
      ...(isSender ? { kmsKeyArn, loadedKmsKeyArn: loaded.state.lambdaKmsKeyId } : {}),
      loaded: membersOfTrigger(loaded.state.lambdaTriggers, state.trigger),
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
        onError: (error) => loaded.reloadAfter(error),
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
              {isEdit && state.lambdaArn !== initialState.lambdaArn && (
                <Alert type="info">
                  <KeptPermissionNote poolId={pool.id} lambdaArn={initialState.lambdaArn} />
                </Alert>
              )}
              {state.trigger === TOKEN_TRIGGER && (
                <VersionField
                  value={state.lambdaVersion}
                  tier={pool.tier}
                  onChange={(lambdaVersion) =>
                    setState((current) => ({ ...current, lambdaVersion }))
                  }
                />
              )}
              {isSender && (
                <KmsKeyField
                  value={state.kmsKeyArn}
                  description="Cognito encrypts the codes and temporary passwords for the function with this key. The custom email and SMS senders share it."
                  errorText={hasSubmitted ? keyError : undefined}
                  onChange={(arn) => setState((current) => ({ ...current, kmsKeyArn: arn }))}
                />
              )}
            </SpaceBetween>
          </Container>
          {state.trigger === 'InboundFederation' && (
            <Alert type="info">The emulator stores this trigger, but does not invoke it.</Alert>
          )}
          {failure && <DialogError error={failure} />}
          {isRefused && (
            <ChangedElsewhereAlert setting={`The ${label} Lambda trigger`}>
              {isSender
                ? 'Save again to replace it and the KMS key of the custom senders with the settings on this page, or cancel to see them.'
                : 'Save again to replace it with the settings on this page, or cancel to see it.'}
            </ChangedElsewhereAlert>
          )}
        </SpaceBetween>
      </Form>
    </form>
  );
}

function AddLambdaTrigger({ pool }: { pool: UserPoolDetail }) {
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
        kmsKeyArn: pool.lambdaKmsKeyId ?? '',
      }}
    />
  );
}

export function AddLambdaTriggerPage() {
  const { poolId = '' } = useParams();
  return (
    <EditFormLoader
      query={useUserPool(poolId)}
      resourceLabel="Lambda triggers"
      notFound={<PoolNotFoundState poolId={poolId} />}
    >
      {(pool) => <AddLambdaTrigger pool={pool} />}
    </EditFormLoader>
  );
}

function EditLambdaTrigger({ pool, trigger }: { pool: UserPoolDetail; trigger: string }) {
  const row = toTriggerRows(pool.lambdaTriggers).find((current) => current.trigger === trigger);
  if (!row) {
    return (
      <NotFoundState
        title="Lambda trigger not found"
        message={`The user pool has no ${trigger} Lambda trigger.`}
        backHref={providersPaths.extensions(pool.id)}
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
        kmsKeyArn: pool.lambdaKmsKeyId ?? '',
      }}
    />
  );
}

export function EditLambdaTriggerPage() {
  const { poolId = '', trigger = '' } = useParams();
  return (
    <EditFormLoader
      query={useUserPool(poolId)}
      resourceLabel="Lambda triggers"
      notFound={<PoolNotFoundState poolId={poolId} />}
    >
      {(pool) => <EditLambdaTrigger pool={pool} trigger={trigger} />}
    </EditFormLoader>
  );
}
