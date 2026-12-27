import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { saveFailure, useLoadedState } from '../../../api/use-loaded-state';
import { ChangedElsewhereAlert } from '../../../components/ChangedElsewhereAlert';
import { FormModal } from '../../../components/FormModal';
import { LambdaFunctionField } from '../../../components/LambdaFunctionField';
import { changedFields } from '../../../utils/changed-fields';
import { errorsOfEdits } from '../edit-errors';
import { useFormFlash } from '../../../shell/use-form-flash';
import {
  type AuthorizerDraft,
  createAuthorizerDraft,
  formatIdentitySource,
  hasAuthorizerErrors,
  type IdentitySourceDraft,
  type IdentitySourceLocation,
  MAX_IDENTITY_SOURCES,
  toAuthorizerInput,
  validateAuthorizer,
} from './websocket-authorizer-model';
import {
  useCreateWebSocketAuthorizer,
  useUpdateWebSocketAuthorizer,
  webSocketKeys,
} from './websocket-queries';
import type { WebSocketAuthorizer, WebSocketAuthorizerChanges } from './websocket-types';

const LOCATION_OPTIONS = [
  { value: 'querystring', label: 'Query string' },
  { value: 'header', label: 'Header' },
];

/**
 * Built without a capture: create or edit a Lambda REQUEST authorizer. Mount it only while open;
 * authorizer is the one being edited.
 */
export function AuthorizerModal({
  apiId,
  authorizer,
  takenNames,
  onDismiss,
}: {
  apiId: string;
  authorizer?: WebSocketAuthorizer;
  takenNames: readonly string[];
  onDismiss: () => void;
}) {
  const flash = useFormFlash('apigateway-websocket-api-authorizer-modal');
  const create = useCreateWebSocketAuthorizer(apiId);
  const update = useUpdateWebSocketAuthorizer(apiId);
  const [opened] = useState(() => createAuthorizerDraft(authorizer));
  const [draft, setDraft] = useState(opened);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const {
    state: authorizers,
    hasChanged,
    reloadAfter,
  } = useLoadedState(webSocketKeys.authorizers(apiId), authorizer ? [authorizer] : []);
  const stored = authorizers.find(({ id }) => id === authorizer?.id) ?? authorizer;
  const validate = (typed: AuthorizerDraft) => validateAuthorizer(typed, takenNames);
  const errors = authorizer
    ? errorsOfEdits(validate, opened, draft, {
        function: 'functionArn',
        sourceNames: 'identitySources',
      })
    : validate(draft);
  const shown = hasSubmitted ? errors : { sourceNames: [] };
  const isNew = authorizer === undefined;

  function change(changes: Partial<AuthorizerDraft>): void {
    setDraft((current) => ({ ...current, ...changes }));
  }

  function changeSource(index: number, changes: Partial<IdentitySourceDraft>): void {
    change({
      identitySources: draft.identitySources.map((source, at) =>
        at === index ? { ...source, ...changes } : source,
      ),
    });
  }

  function save(): void {
    setHasSubmitted(true);
    if (hasAuthorizerErrors(errors)) return;
    const input = toAuthorizerInput(draft);
    const options = {
      onSuccess: () => {
        flash.reportSuccess(
          `Successfully ${isNew ? 'created' : 'updated'} authorizer ${input.name}.`,
        );
        onDismiss();
      },
    };
    if (!authorizer || !stored) {
      create.mutate(input, options);
      return;
    }
    const { grantPermission } = input;
    const changes: WebSocketAuthorizerChanges = changedFields(
      { ...toAuthorizerInput(opened), grantPermission },
      input,
    );
    if (Object.keys(changes).length === 0) {
      onDismiss();
      return;
    }
    if (changes.identitySources) changes.loaded = { identitySources: stored.identitySources };
    update.mutate(
      { authorizerId: authorizer.id, input: { ...changes, grantPermission } },
      { ...options, onError: (error) => void reloadAfter(error) },
    );
  }

  return (
    <FormModal
      size="medium"
      header={isNew ? 'Create authorizer' : 'Edit authorizer'}
      saveLabel={isNew ? 'Create authorizer' : undefined}
      saving={create.isPending || update.isPending}
      error={saveFailure(
        create.error ?? update.error,
        `Failed to ${isNew ? 'create' : 'update'} authorizer ${draft.name.trim()}`,
      )}
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        {hasChanged && stored && (
          <ChangedElsewhereAlert setting="The identity sources of this authorizer">
            They are {stored.identitySources.map(formatIdentitySource).join(', ') || 'gone'} now.
            Saving again replaces them.
          </ChangedElsewhereAlert>
        )}
        <FormField label="Name" constraintText="Letters, numbers, - and _." errorText={shown.name}>
          <Input
            value={draft.name}
            ariaLabel="Name"
            placeholder="token-authorizer"
            invalid={shown.name !== undefined}
            onChange={({ detail }) => change({ name: detail.value })}
          />
        </FormField>
        <LambdaFunctionField
          value={draft.functionArn}
          label="Lambda function"
          description="The function answers each connection request with an IAM policy that allows or denies execute-api:Invoke."
          errorText={shown.function}
          onChange={(functionArn) => change({ functionArn })}
        />
        <Checkbox
          checked={draft.grantPermission}
          description="API Gateway needs a resource-based permission on the function to invoke it."
          onChange={({ detail }) => change({ grantPermission: detail.checked })}
        >
          Grant API Gateway permission to invoke your Lambda function
        </Checkbox>
        <FormField
          label="Identity sources"
          description="The request values the function reads. API Gateway refuses a connection that lacks one with 401 Unauthorized."
          errorText={shown.identitySources}
        >
          <AttributeEditor<IdentitySourceDraft>
            items={draft.identitySources}
            addButtonText="Add identity source"
            removeButtonText="Remove"
            isItemRemovable={() => true}
            additionalInfo={`You can add up to ${MAX_IDENTITY_SOURCES} identity sources.`}
            disableAddButton={draft.identitySources.length >= MAX_IDENTITY_SOURCES}
            onAddButtonClick={() =>
              change({
                identitySources: [...draft.identitySources, { location: 'header', name: '' }],
              })
            }
            onRemoveButtonClick={({ detail }) =>
              change({
                identitySources: draft.identitySources.filter(
                  (_source, index) => index !== detail.itemIndex,
                ),
              })
            }
            definition={[
              {
                label: 'Source',
                control: (source, index) => (
                  <Select
                    selectedOption={
                      LOCATION_OPTIONS.find((option) => option.value === source.location) ?? null
                    }
                    options={LOCATION_OPTIONS}
                    ariaLabel={`Source ${index + 1}`}
                    onChange={({ detail }) =>
                      changeSource(index, {
                        location: detail.selectedOption.value as IdentitySourceLocation,
                      })
                    }
                  />
                ),
              },
              {
                label: 'Name',
                errorText: (_source, index) => shown.sourceNames[index],
                control: (source, index) => (
                  <Input
                    value={source.name}
                    ariaLabel={`Identity source name ${index + 1}`}
                    placeholder="token"
                    invalid={shown.sourceNames[index] !== undefined}
                    onChange={({ detail }) => changeSource(index, { name: detail.value })}
                  />
                ),
              },
            ]}
            empty="No identity sources"
          />
        </FormField>
      </SpaceBetween>
    </FormModal>
  );
}
