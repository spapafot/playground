import Autosuggest from '@cloudscape-design/components/autosuggest';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import Tiles from '@cloudscape-design/components/tiles';
import Toggle from '@cloudscape-design/components/toggle';
import { type FormEvent, type ReactNode, useState } from 'react';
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
import { DEFAULT_REGION } from '../../../config';
import { apigatewayPaths } from '../apigateway-paths';
import { errorsOfEdits } from '../edit-errors';
import { useUserPoolOptions } from '../rest-authorizers/user-pool-options';
import { useFormFlash } from '../../../shell/use-form-flash';
import {
  buildHttpAuthorizerInput,
  createDefaultHttpAuthorizerValues,
  DEFAULT_IDENTITY_SOURCE,
  describeIdentity,
  hasHttpAuthorizerErrors,
  httpAuthorizerChanges,
  type HttpAuthorizerFormErrors,
  type HttpAuthorizerFormValues,
  type HttpAuthorizerKind,
  httpAuthorizerValuesFrom,
  type PayloadFormatVersion,
  validateHttpAuthorizer,
} from './http-authorizer-form-model';
import {
  httpAuthorizerKeys,
  useCreateHttpAuthorizer,
  useHttpAuthorizers,
  useUpdateHttpAuthorizer,
} from './http-authorizers-queries';
import type { HttpAuthorizer } from './http-authorizers-types';

const TYPE_TILES = [
  {
    value: 'jwt',
    label: 'JWT',
    description: 'Check JSON Web Tokens from an issuer such as a Cognito user pool.',
  },
  {
    value: 'lambda',
    label: 'Lambda',
    description: 'Call a Lambda function to authorize requests.',
  },
];

interface FieldsProps {
  values: HttpAuthorizerFormValues;
  errors: HttpAuthorizerFormErrors;
  onChange: (changes: Partial<HttpAuthorizerFormValues>) => void;
}

function OptionalLabel({ children }: { children: ReactNode }) {
  return (
    <>
      {children} - <i>optional</i>
    </>
  );
}

function cognitoIssuer(userPoolId: string): string {
  return `https://cognito-idp.${DEFAULT_REGION}.amazonaws.com/${userPoolId}`;
}

function JwtFields({ values, errors, onChange }: FieldsProps) {
  const pools = useUserPoolOptions();
  const issuerOptions = (pools.data ?? []).map((pool) => ({
    value: cognitoIssuer(pool.id),
    label: pool.name,
    description: cognitoIssuer(pool.id),
  }));
  return (
    <SpaceBetween size="l">
      <FormField
        label="Identity source"
        description="Where the token comes from. API Gateway reads it from this header or query string parameter."
        errorText={errors.identitySource}
      >
        <Input
          value={values.identitySource}
          placeholder={DEFAULT_IDENTITY_SOURCE}
          ariaLabel="Identity source"
          onChange={({ detail }) => onChange({ identitySource: detail.value })}
        />
      </FormField>
      <FormField
        label="Issuer URL"
        description="The emulator checks tokens of its own Cognito user pools. Choose a pool or enter its URL."
        errorText={errors.issuer}
      >
        <Autosuggest
          value={values.issuer}
          options={issuerOptions}
          placeholder="https://cognito-idp.us-east-1.amazonaws.com/<user pool ID>"
          ariaLabel="Issuer URL"
          enteredTextLabel={(value) => `Use "${value}"`}
          statusType={pools.isPending ? 'loading' : 'finished'}
          loadingText="Loading user pools"
          empty="No user pools"
          onChange={({ detail }) => onChange({ issuer: detail.value })}
        />
      </FormField>
      <FormField
        label="Audience"
        description="The audiences a token may be for, one per line. For Cognito, the app client IDs."
        errorText={errors.audiences}
      >
        <Textarea
          value={values.audiences}
          ariaLabel="Audience"
          onChange={({ detail }) => onChange({ audiences: detail.value })}
        />
      </FormField>
    </SpaceBetween>
  );
}

function LambdaFields({ values, errors, onChange, isNew }: FieldsProps & { isNew: boolean }) {
  return (
    <SpaceBetween size="l">
      <LambdaFunctionField
        value={values.functionValue}
        errorText={errors.functionValue}
        onChange={(functionValue) => onChange({ functionValue })}
      />
      <FormField label="Payload format version">
        <RadioGroup
          value={values.payloadFormatVersion}
          ariaLabel="Payload format version"
          items={[
            { value: '2.0', label: '2.0' },
            { value: '1.0', label: '1.0', description: 'The REST API request format.' },
          ]}
          onChange={({ detail }) =>
            onChange({ payloadFormatVersion: detail.value as PayloadFormatVersion })
          }
        />
      </FormField>
      {values.payloadFormatVersion === '2.0' && (
        <FormField label="Response mode">
          <RadioGroup
            value={values.simpleResponses ? 'simple' : 'policy'}
            ariaLabel="Response mode"
            items={[
              {
                value: 'simple',
                label: 'Simple',
                description: 'The function returns isAuthorized: true or false.',
              },
              {
                value: 'policy',
                label: 'IAM policy',
                description: 'The function returns an IAM policy document.',
              },
            ]}
            onChange={({ detail }) => onChange({ simpleResponses: detail.value === 'simple' })}
          />
        </FormField>
      )}
      <FormField
        label={<OptionalLabel>Identity sources</OptionalLabel>}
        description="Request values the authorizer needs, one per line. Without them, API Gateway answers 401 before calling the function."
        errorText={errors.identitySources}
      >
        <Textarea
          value={values.identitySources}
          placeholder={DEFAULT_IDENTITY_SOURCE}
          ariaLabel="Identity sources"
          onChange={({ detail }) => onChange({ identitySources: detail.value })}
        />
      </FormField>
      <FormField
        label="Authorizer caching"
        description="Caches the function's answer for the identity sources."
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
      <FormField
        label="Invoke permissions"
        description="API Gateway needs a resource-based permission on the function to invoke it."
      >
        <Checkbox
          checked={values.grantPermission}
          onChange={({ detail }) => onChange({ grantPermission: detail.checked })}
        >
          {isNew
            ? 'Grant API Gateway permission to invoke your Lambda function'
            : 'Grant the permission again, for example for another function'}
        </Checkbox>
      </FormField>
    </SpaceBetween>
  );
}

interface HttpAuthorizerFormProps {
  apiId: string;
  authorizers: HttpAuthorizer[];
  /** As it was when the form was opened. */
  existing: HttpAuthorizer | null;
}

function HttpAuthorizerForm({ apiId, authorizers, existing }: HttpAuthorizerFormProps) {
  const navigate = useNavigate();
  const flash = useFormFlash('apigateway-http-authorizers-http-authorizer-form');
  const create = useCreateHttpAuthorizer(apiId);
  const update = useUpdateHttpAuthorizer(apiId);
  const {
    state: storedAuthorizers,
    hasChanged,
    reloadAfter,
  } = useLoadedState(httpAuthorizerKeys.list(apiId), authorizers);
  const stored = storedAuthorizers.find(({ id }) => id === existing?.id) ?? existing;
  const [opened] = useState<HttpAuthorizerFormValues>(() =>
    existing ? httpAuthorizerValuesFrom(existing) : createDefaultHttpAuthorizerValues(),
  );
  const [values, setValues] = useState(opened);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const takenNames = authorizers
    .filter((authorizer) => authorizer.id !== existing?.id)
    .map((authorizer) => authorizer.name);
  const validate = (typed: HttpAuthorizerFormValues) => validateHttpAuthorizer(typed, takenNames);
  const errors = existing ? errorsOfEdits(validate, opened, values) : validate(values);
  const shownErrors = hasSubmitted ? errors : {};
  const manageHref = apigatewayPaths.httpAuthorization(apiId, 'manage');

  function change(changes: Partial<HttpAuthorizerFormValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasHttpAuthorizerErrors(errors)) return;
    const name = values.name.trim();
    if (!existing || !stored) {
      create.mutate(buildHttpAuthorizerInput(values), {
        onSuccess: () => {
          flash.reportSuccess(`Successfully created authorizer ${name}.`);
          navigate(manageHref);
        },
        onError: (error) => flash.reportFailure(error, 'Failed to create the authorizer'),
      });
      return;
    }
    const changes = httpAuthorizerChanges(existing, values, stored);
    if (!changes) {
      navigate(manageHref);
      return;
    }
    update.mutate(
      { authorizerId: existing.id, changes },
      {
        onSuccess: () => {
          flash.reportSuccess(`Successfully updated authorizer ${name}.`);
          navigate(manageHref);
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
            onCancel={() => navigate(manageHref)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Authorizer settings</Header>}>
            <SpaceBetween size="l">
              {/* A changed type keeps the old type's settings, so only new authorizers choose one */}
              {!existing && (
                <FormField label="Authorizer type">
                  <Tiles
                    value={values.kind}
                    items={TYPE_TILES}
                    ariaLabel="Authorizer type"
                    onChange={({ detail }) => change({ kind: detail.value as HttpAuthorizerKind })}
                  />
                </FormField>
              )}
              <FormField
                label="Name"
                constraintText="Use letters, numbers, hyphens and underscores."
                errorText={shownErrors.name}
              >
                <Input
                  value={values.name}
                  ariaLabel="Name"
                  onChange={({ detail }) => change({ name: detail.value })}
                />
              </FormField>
              {values.kind === 'jwt' ? (
                <JwtFields values={values} errors={shownErrors} onChange={change} />
              ) : (
                <LambdaFields
                  values={values}
                  errors={shownErrors}
                  onChange={change}
                  isNew={!existing}
                />
              )}
            </SpaceBetween>
          </Container>
          {hasChanged && stored && (
            <ChangedElsewhereAlert setting={`Authorizer ${stored.name}`}>
              {describeIdentity(stored)} Saving again uses the settings above.
              {stored.type === 'JWT' &&
                ' Audiences that were added or removed elsewhere stay that way.'}
            </ChangedElsewhereAlert>
          )}
        </SpaceBetween>
      </Form>
    </form>
  );
}

/** Built without a capture: Create authorizer and Edit authorizer of an HTTP API. */
export function HttpAuthorizerFormPage() {
  const { apiId = '', authorizerId } = useParams();
  const query = useHttpAuthorizers(apiId);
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
          <HttpAuthorizerForm apiId={apiId} authorizers={authorizers} existing={existing} />
        ) : (
          <NotFoundState
            title="Authorizer not found"
            message={`The authorizer ${authorizerId} does not exist in this API.`}
            backHref={apigatewayPaths.httpAuthorization(apiId, 'manage')}
            backText="Back to authorizers"
          />
        );
      }}
    </OpenedForm>
  );
}
