import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Multiselect from '@cloudscape-design/components/multiselect';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';
import Toggle from '@cloudscape-design/components/toggle';
import { type FormEvent, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { freshData } from '../../../api/fresh-data';
import { useLoadedState } from '../../../api/use-loaded-state';
import { ChangedElsewhereAlert } from '../../../components/ChangedElsewhereAlert';
import { FormActions } from '../../../components/FormActions';
import { LambdaFunctionField } from '../../../components/LambdaFunctionField';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { OpenedForm } from '../../../components/OpenedForm';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { apigatewayPaths } from '../apigateway-paths';
import { errorsOfEdits } from '../edit-errors';
import { useFormFlash } from '../../../shell/use-form-flash';
import {
  authorizerChanges,
  type AuthorizerFormErrors,
  type AuthorizerFormValues,
  type AuthorizerKind,
  authorizerValuesFrom,
  buildAuthorizerInput,
  createDefaultAuthorizerValues,
  describeIdentity,
  hasAuthorizerErrors,
  IDENTITY_SOURCE_TYPES,
  type IdentitySourceType,
  type LambdaPayload,
  validateAuthorizer,
} from './authorizer-form-model';
import {
  restAuthorizerKeys,
  useCreateAuthorizer,
  useRestAuthorizers,
  useUpdateAuthorizer,
} from './rest-authorizers-queries';
import type { RestAuthorizer } from './rest-authorizers-types';
import { useUserPoolOptions } from './user-pool-options';

const TYPE_TILES = [
  { value: 'lambda', label: 'Lambda', description: 'Use a Lambda function to authorize requests.' },
  {
    value: 'cognito',
    label: 'Cognito',
    description: 'Use a Cognito user pool to authorize requests.',
  },
];

interface FieldsProps {
  values: AuthorizerFormValues;
  errors: AuthorizerFormErrors;
  onChange: (changes: Partial<AuthorizerFormValues>) => void;
}

function OptionalLabel({ text }: { text: string }) {
  return (
    <>
      {text} - <i>optional</i>
    </>
  );
}

function TokenSourceFields({ values, errors, onChange }: FieldsProps) {
  return (
    <SpaceBetween size="l">
      <FormField
        label="Token source"
        description="The name of the header that carries the token."
        errorText={errors.tokenSource}
      >
        <Input
          value={values.tokenSource}
          placeholder="Authorization"
          ariaLabel="Token source"
          onChange={({ detail }) => onChange({ tokenSource: detail.value })}
        />
      </FormField>
      <FormField
        label={<OptionalLabel text="Token validation" />}
        description="A regular expression the token must match before the authorizer is called."
        errorText={errors.tokenValidation}
      >
        <Input
          value={values.tokenValidation}
          placeholder="^Bearer [-0-9a-zA-Z._]*$"
          ariaLabel="Token validation"
          onChange={({ detail }) => onChange({ tokenValidation: detail.value })}
        />
      </FormField>
    </SpaceBetween>
  );
}

function IdentitySourceFields({ values, errors, onChange }: FieldsProps) {
  const rows = values.identitySources;
  function replace(index: number, changes: Partial<AuthorizerFormValues['identitySources'][0]>) {
    onChange({
      identitySources: rows.map((row, rowIndex) =>
        rowIndex === index ? { ...row, ...changes } : row,
      ),
    });
  }
  return (
    <FormField
      label="Identity sources"
      description="The request values the authorizer receives. API Gateway caches its answer by them."
      errorText={errors.identitySources}
    >
      <AttributeEditor
        items={rows}
        addButtonText="Add identity source"
        removeButtonText="Remove"
        empty="No identity sources"
        onAddButtonClick={() =>
          onChange({ identitySources: [...rows, { type: 'header', key: '' }] })
        }
        onRemoveButtonClick={({ detail }) =>
          onChange({ identitySources: rows.filter((_row, index) => index !== detail.itemIndex) })
        }
        definition={[
          {
            label: 'Identity source type',
            control: (row, index) => (
              <Select
                selectedOption={
                  IDENTITY_SOURCE_TYPES.find((option) => option.value === row.type) ?? null
                }
                options={IDENTITY_SOURCE_TYPES}
                ariaLabel={`Identity source type ${index + 1}`}
                onChange={({ detail }) =>
                  replace(index, {
                    type: (detail.selectedOption.value ?? 'header') as IdentitySourceType,
                  })
                }
              />
            ),
          },
          {
            label: 'Key',
            errorText: (_row, index) => errors.identitySourceRows[index],
            control: (row, index) => (
              <Input
                value={row.key}
                ariaLabel={`Key ${index + 1}`}
                onChange={({ detail }) => replace(index, { key: detail.value })}
              />
            ),
          },
        ]}
      />
    </FormField>
  );
}

function LambdaFields({ values, errors, onChange }: FieldsProps) {
  return (
    <SpaceBetween size="l">
      <LambdaFunctionField
        value={values.functionValue}
        errorText={errors.functionValue}
        description="Without an invoke role, API Gateway gets permission to invoke the function."
        onChange={(functionValue) => onChange({ functionValue })}
      />
      <FormField
        label={<OptionalLabel text="Lambda invoke role" />}
        description="The IAM role API Gateway assumes to invoke the function."
        errorText={errors.invokeRole}
      >
        <Input
          value={values.invokeRole}
          placeholder="arn:aws:iam::000000000000:role/authorizer-invoke"
          ariaLabel="Lambda invoke role"
          onChange={({ detail }) => onChange({ invokeRole: detail.value })}
        />
      </FormField>
      <FormField label="Lambda event payload">
        <RadioGroup
          value={values.payload}
          ariaLabel="Lambda event payload"
          items={[
            {
              value: 'TOKEN',
              label: 'Token',
              description: 'The function receives the caller identity in one header.',
            },
            {
              value: 'REQUEST',
              label: 'Request',
              description:
                'The function receives headers, query strings, stage variables and context.',
            },
          ]}
          onChange={({ detail }) => onChange({ payload: detail.value as LambdaPayload })}
        />
      </FormField>
      {values.payload === 'TOKEN' ? (
        <TokenSourceFields values={values} errors={errors} onChange={onChange} />
      ) : (
        <IdentitySourceFields values={values} errors={errors} onChange={onChange} />
      )}
      <FormField
        label="Authorization caching"
        description="Caches the authorizer's answer for the identity sources."
      >
        <Toggle
          checked={values.cachingEnabled}
          onChange={({ detail }) => onChange({ cachingEnabled: detail.checked })}
        >
          Turn on
        </Toggle>
      </FormField>
      {values.cachingEnabled && (
        <FormField label="TTL" description="In seconds, up to 3600." errorText={errors.ttl}>
          <Input
            value={values.ttl}
            type="number"
            inputMode="numeric"
            ariaLabel="TTL"
            onChange={({ detail }) => onChange({ ttl: detail.value })}
          />
        </FormField>
      )}
    </SpaceBetween>
  );
}

function CognitoFields({ values, errors, onChange }: FieldsProps) {
  const pools = useUserPoolOptions();
  const known = pools.data ?? [];
  const options = [
    ...known.map((pool) => ({ value: pool.arn, label: pool.name, description: pool.id })),
    ...values.userPoolArns
      .filter((arn) => !known.some((pool) => pool.arn === arn))
      .map((arn) => ({ value: arn, label: arn.split('/').pop() ?? arn, description: arn })),
  ];
  return (
    <SpaceBetween size="l">
      <FormField label="Cognito user pools" errorText={errors.userPoolArns}>
        <Multiselect
          selectedOptions={options.filter((option) => values.userPoolArns.includes(option.value))}
          options={options}
          placeholder="Choose user pools"
          ariaLabel="Cognito user pools"
          statusType={pools.isPending ? 'loading' : pools.isError ? 'error' : 'finished'}
          loadingText="Loading user pools"
          errorText="The user pools could not be loaded."
          empty="No user pools"
          onChange={({ detail }) =>
            onChange({
              userPoolArns: detail.selectedOptions.map((option) => option.value ?? ''),
            })
          }
        />
      </FormField>
      <TokenSourceFields values={values} errors={errors} onChange={onChange} />
    </SpaceBetween>
  );
}

interface AuthorizerFormProps {
  apiId: string;
  authorizers: RestAuthorizer[];
  /** As it was when the form was opened. */
  existing: RestAuthorizer | null;
}

function AuthorizerForm({ apiId, authorizers, existing }: AuthorizerFormProps) {
  const navigate = useNavigate();
  const flash = useFormFlash('apigateway-rest-authorizers-authorizer-form');
  const create = useCreateAuthorizer(apiId);
  const update = useUpdateAuthorizer(apiId);
  const {
    state: storedAuthorizers,
    hasChanged,
    reloadAfter,
  } = useLoadedState(restAuthorizerKeys.list(apiId), authorizers);
  const stored = storedAuthorizers.find(({ id }) => id === existing?.id) ?? existing;
  const [opened] = useState<AuthorizerFormValues>(() =>
    existing ? authorizerValuesFrom(existing) : createDefaultAuthorizerValues(),
  );
  const [values, setValues] = useState(opened);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const takenNames = authorizers
    .filter((authorizer) => authorizer.id !== existing?.id)
    .map((authorizer) => authorizer.name);
  const validate = (typed: AuthorizerFormValues) => validateAuthorizer(typed, takenNames);
  const errors = existing
    ? errorsOfEdits(validate, opened, values, { identitySourceRows: 'identitySources' })
    : validate(values);
  const shownErrors: AuthorizerFormErrors = hasSubmitted ? errors : { identitySourceRows: [] };
  const listHref = apigatewayPaths.restAuthorizers(apiId);

  function change(changes: Partial<AuthorizerFormValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasAuthorizerErrors(errors)) return;
    const name = values.name.trim();
    if (!existing || !stored) {
      create.mutate(buildAuthorizerInput(values, null), {
        onSuccess: () => {
          flash.reportSuccess(`Successfully created authorizer ${name}.`);
          navigate(listHref);
        },
        onError: (error) => flash.reportFailure(error, 'Failed to create the authorizer'),
      });
      return;
    }
    const changes = authorizerChanges(existing, values, stored);
    if (!changes) {
      navigate(listHref);
      return;
    }
    update.mutate(
      { authorizerId: existing.id, changes },
      {
        onSuccess: () => {
          flash.reportSuccess(`Successfully updated authorizer ${name}.`);
          navigate(listHref);
        },
        onError: (error) => {
          if (!reloadAfter(error)) flash.reportFailure(error, 'Failed to update the authorizer');
        },
      },
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={
          <Header variant="h1">
            {existing ? `Edit authorizer ${existing.name}` : 'Create authorizer'}
          </Header>
        }
        actions={
          <FormActions
            submitLabel={existing ? 'Save changes' : 'Create authorizer'}
            isSubmitting={create.isPending || update.isPending}
            onCancel={() => navigate(listHref)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Authorizer details</Header>}>
            <SpaceBetween size="l">
              <FormField label="Authorizer name" errorText={shownErrors.name}>
                <Input
                  value={values.name}
                  ariaLabel="Authorizer name"
                  onChange={({ detail }) => change({ name: detail.value })}
                />
              </FormField>
              <FormField label="Authorizer type">
                <Tiles
                  value={values.kind}
                  items={TYPE_TILES}
                  ariaLabel="Authorizer type"
                  onChange={({ detail }) => change({ kind: detail.value as AuthorizerKind })}
                />
              </FormField>
              {values.kind === 'lambda' ? (
                <LambdaFields values={values} errors={shownErrors} onChange={change} />
              ) : (
                <CognitoFields values={values} errors={shownErrors} onChange={change} />
              )}
            </SpaceBetween>
          </Container>
          {hasChanged && stored && (
            <ChangedElsewhereAlert setting={`Authorizer ${stored.name}`}>
              {describeIdentity(stored)} Saving again uses the settings above.
              {stored.type === 'COGNITO_USER_POOLS' &&
                ' User pools that were added or removed elsewhere stay that way.'}
            </ChangedElsewhereAlert>
          )}
        </SpaceBetween>
      </Form>
    </form>
  );
}

function AuthorizerFormContent({ apiId, authorizerId }: { apiId: string; authorizerId?: string }) {
  const query = useRestAuthorizers(apiId);
  const { error, refetch } = query;
  const openedWith = freshData(query);
  // A later read that fails leaves the form and what the user typed
  if (!openedWith) {
    return error ? (
      <ResourceErrorAlert
        error={error}
        resourceLabel="authorizers"
        onRetry={() => void refetch()}
      />
    ) : (
      <LoadingState text="Loading authorizers" />
    );
  }
  return (
    <OpenedForm openedWith={openedWith}>
      {(authorizers) => {
        const existing = authorizers.find((authorizer) => authorizer.id === authorizerId) ?? null;
        return authorizerId === undefined || existing ? (
          <AuthorizerForm apiId={apiId} authorizers={authorizers} existing={existing} />
        ) : (
          <NotFoundState
            title="Authorizer not found"
            message={`The authorizer ${authorizerId} does not exist in this API.`}
            backHref={apigatewayPaths.restAuthorizers(apiId)}
            backText="Back to authorizers"
          />
        );
      }}
    </OpenedForm>
  );
}

/** Built without a capture: Create authorizer and Edit authorizer. */
export function AuthorizerFormPage() {
  const { apiId = '', authorizerId } = useParams();
  return <AuthorizerFormContent apiId={apiId} authorizerId={authorizerId} />;
}
