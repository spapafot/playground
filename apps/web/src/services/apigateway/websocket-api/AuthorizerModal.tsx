import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { LambdaFunctionField } from '../../../components/LambdaFunctionField';
import { useNotifications, useReportError } from '../../../shell/notifications';
import {
  type AuthorizerDraft,
  createAuthorizerDraft,
  hasAuthorizerErrors,
  type IdentitySourceDraft,
  type IdentitySourceLocation,
  MAX_IDENTITY_SOURCES,
  toAuthorizerInput,
  validateAuthorizer,
} from './websocket-authorizer-model';
import { useCreateWebSocketAuthorizer, useUpdateWebSocketAuthorizer } from './websocket-queries';
import type { WebSocketAuthorizer } from './websocket-types';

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
  const { notify } = useNotifications();
  const reportError = useReportError();
  const create = useCreateWebSocketAuthorizer(apiId);
  const update = useUpdateWebSocketAuthorizer(apiId);
  const [draft, setDraft] = useState(() => createAuthorizerDraft(authorizer));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateAuthorizer(draft, takenNames);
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
        notify({
          type: 'success',
          content: `Successfully ${isNew ? 'created' : 'updated'} authorizer ${input.name}.`,
        });
        onDismiss();
      },
      onError: (error: Parameters<typeof reportError>[0]) =>
        reportError(error, `Failed to ${isNew ? 'create' : 'update'} authorizer ${input.name}`),
    };
    if (authorizer) {
      update.mutate({ authorizerId: authorizer.id, input }, options);
    } else {
      create.mutate(input, options);
    }
  }

  return (
    <Modal
      visible
      size="medium"
      header={isNew ? 'Create authorizer' : 'Edit authorizer'}
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={create.isPending || update.isPending} onClick={save}>
              {isNew ? 'Create authorizer' : 'Save changes'}
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="l">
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
    </Modal>
  );
}
