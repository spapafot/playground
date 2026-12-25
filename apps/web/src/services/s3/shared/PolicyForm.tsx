import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { UseMutationResult } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { type ApiError, isChangedSinceOpened } from '../../../api/client';
import { ChangedPolicyAlert } from '../../../components/ChangedPolicyAlert';
import { CopyableValue } from '../../../components/CopyableValue';
import { FormActions } from '../../../components/FormActions';
import { JsonEditor } from '../../../components/JsonEditor';
import { useNotifications } from '../../../shell/notifications';
import { getJsonErrorText, isSameJson } from '../../../utils/json';
import { formatJsonDocument } from '../json-document';
import { useLoadedValue } from './use-loaded-value';

/** What a save of a policy sends. */
export interface PolicyInput {
  policy: string;
  /** The policy as the page last read it, null for none. */
  loaded: string | null;
}

interface PolicyFormProps {
  /** For example "Access point policy". It names the container and the editor. */
  title: string;
  description: string;
  /** Label of the ARN above the editor, for example "Access Point ARN". */
  arnLabel: string;
  arn: string;
  /** The stored policy, or null when there is none yet. */
  policy: string | null;
  mutation: UseMutationResult<void, ApiError, PolicyInput>;
  /** Where Cancel and a successful save lead. */
  returnPath: string;
}

/** Edits a resource policy as JSON, for every S3 resource that has one. */
export function PolicyForm({
  title,
  description,
  arnLabel,
  arn,
  policy,
  mutation,
  returnPath,
}: PolicyFormProps) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const [text, setText] = useState(() => formatJsonDocument(policy));
  const { loaded, hasChanged, noteRefusal } = useLoadedValue(policy);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const jsonError = getJsonErrorText(text);
  const errorText = jsonError ?? (isSubmitted && !text.trim() ? 'Enter a policy.' : undefined);

  function submit(event: FormEvent): void {
    event.preventDefault();
    setIsSubmitted(true);
    if (jsonError || !text.trim()) return;
    // The same policy changes nothing, and sending it could undo a change made elsewhere
    if (!hasChanged && isSameJson(text, loaded ?? '')) {
      navigate(returnPath);
      return;
    }
    mutation.mutate(
      { policy: text, loaded },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Successfully edited ${title.toLowerCase()}.` });
          navigate(returnPath);
        },
        onError: noteRefusal,
      },
    );
  }

  return (
    <form onSubmit={submit}>
      <Form
        errorText={isChangedSinceOpened(mutation.error) ? undefined : mutation.error?.message}
        actions={
          <FormActions
            submitLabel="Save changes"
            isSubmitting={mutation.isPending}
            onCancel={() => navigate(returnPath)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container
            header={
              <Header variant="h2" description={description}>
                {title}
              </Header>
            }
          >
            <SpaceBetween size="l">
              <FormField label={arnLabel}>
                <CopyableValue label={arnLabel} value={arn} />
              </FormField>
              <FormField label="Policy" stretch>
                <JsonEditor
                  value={text}
                  onChange={setText}
                  ariaLabel={title}
                  errorText={errorText}
                />
              </FormField>
            </SpaceBetween>
          </Container>
          {hasChanged && (
            <ChangedPolicyAlert policyName={title.toLowerCase()} storedPolicy={loaded} />
          )}
        </SpaceBetween>
      </Form>
    </form>
  );
}
