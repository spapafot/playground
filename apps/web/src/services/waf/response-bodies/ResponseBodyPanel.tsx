import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { type FormEvent, useState } from 'react';

import { saveFailure, useLoadedState } from '../../../api/use-loaded-state';
import { ChangedElsewhereAlert } from '../../../components/ChangedElsewhereAlert';
import { FormActions } from '../../../components/FormActions';
import { JsonBlock } from '../../../components/JsonBlock';
import { NotFoundState } from '../../../components/NotFoundState';
import { OpenedForm } from '../../../components/OpenedForm';
import { useNotifications } from '../../../shell/notifications';
import { isSameValue } from '../../../utils/changed-fields';
import { DeleteDialog } from '../components/DeleteDialog';
import { usePanelNavigation, useUnsavedInput } from '../panels/panel-navigation';
import { PanelBody } from '../panels/PanelBody';
import type { RuleHolderRef } from '../panels/rule-holder';
import { RuleHolderState } from '../panels/RuleHolderState';
import { wafApi } from '../waf-api';
import { useWafSave, wafKeys } from '../waf-queries';
import type { ResponseBodyEdit, ResponseContentType, RuleGroupDetail } from '../waf-types';
import {
  CONTENT_TYPE_LABELS,
  findResponseBodyErrors,
  toResponseBody,
  toResponseBodyDraft,
} from './response-body-draft';

const LIST_PANEL = 'response-bodies';
const CONTENT_TYPES = Object.entries(CONTENT_TYPE_LABELS).map(([value, label]) => ({
  value,
  label,
}));

interface ResponseBodyFormProps {
  holder: RuleHolderRef;
  openedWith: RuleGroupDetail;
  /** Undefined for a new one. */
  bodyName: string | undefined;
}

function ResponseBodyForm({ holder: { kind, key }, openedWith, bodyName }: ResponseBodyFormProps) {
  const { notify } = useNotifications();
  const { open, finish } = usePanelNavigation();
  const save = useWafSave((edit: ResponseBodyEdit) => wafApi.putResponseBody(kind, key, edit));
  const deletion = useWafSave((name: string) => wafApi.deleteResponseBody(kind, key, name));
  const { state, hasChanged, reloadAfter } = useLoadedState(wafKeys.detail(kind, key), openedWith);
  const bodyOf = ({ document }: RuleGroupDetail) =>
    (bodyName !== undefined && document.CustomResponseBodies?.[bodyName]) || null;
  const stored = bodyOf(state);
  const [opened] = useState(() => toResponseBodyDraft(bodyName ?? '', bodyOf(openedWith)));
  const [draft, setDraft] = useState(opened);
  const [showErrors, setShowErrors] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  useUnsavedInput(!isSameValue(opened, draft));
  const errors = findResponseBodyErrors(draft);
  const shownErrors = showErrors ? errors : {};
  const isNew = bodyName === undefined;

  function submit(event: FormEvent): void {
    event.preventDefault();
    setShowErrors(true);
    if (Object.keys(errors).length > 0) return;
    save.mutate(
      { name: draft.name, body: toResponseBody(draft), loaded: stored },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Custom response body ${draft.name} was saved.` });
          finish(LIST_PANEL);
        },
        onError: (error) => void reloadAfter(error),
      },
    );
  }

  return (
    <>
      <form onSubmit={submit}>
        <PanelBody
          error={saveFailure(save.error, 'Failed to save the custom response body')}
          footer={
            <SpaceBetween direction="horizontal" size="xs">
              {!isNew && (
                <Button formAction="none" onClick={() => setIsDeleting(true)}>
                  Delete
                </Button>
              )}
              <FormActions
                submitLabel="Save"
                isSubmitting={save.isPending}
                onCancel={() => open(LIST_PANEL)}
              />
            </SpaceBetween>
          }
        >
          <Container>
            <SpaceBetween size="l">
              <FormField
                label="Response body object name"
                description="Enter the name for the response body. You'll use the name to reference this response body in the rules."
                constraintText={
                  isNew
                    ? 'The name must have 1-128 characters. Valid characters: A-Z, a-z, 0-9, hyphen (-), and underscore (_).'
                    : 'Rules refer to the name, so it cannot be changed.'
                }
                errorText={shownErrors.name}
              >
                <Input
                  value={draft.name}
                  disabled={!isNew}
                  onChange={({ detail }) => setDraft({ ...draft, name: detail.value })}
                />
              </FormField>
              <FormField label="Content type">
                <RadioGroup
                  value={draft.contentType}
                  items={CONTENT_TYPES}
                  onChange={({ detail }) =>
                    setDraft({ ...draft, contentType: detail.value as ResponseContentType })
                  }
                />
              </FormField>
              <FormField
                label="Response body"
                description="The response body can be plain text, HTML, or JSON."
                constraintText="Response body cannot exceed 4 KB in size."
                errorText={shownErrors.content}
              >
                <Textarea
                  value={draft.content}
                  onChange={({ detail }) => setDraft({ ...draft, content: detail.value })}
                />
              </FormField>
            </SpaceBetween>
          </Container>
          {hasChanged && (
            <ChangedElsewhereAlert setting={`Response body ${draft.name}`}>
              {stored
                ? 'Saving again replaces what is stored now:'
                : 'It was deleted. Saving again creates it again.'}
              {stored && <JsonBlock text={stored.Content} label="stored response body" />}
            </ChangedElsewhereAlert>
          )}
        </PanelBody>
      </form>
      {isDeleting && (
        <DeleteDialog
          resourceType="custom response body"
          name={draft.name}
          deletion={deletion}
          variables={draft.name}
          onDismiss={() => setIsDeleting(false)}
          onDeleted={() => finish(LIST_PANEL)}
        />
      )}
    </>
  );
}

interface ResponseBodyPanelProps {
  holder: RuleHolderRef;
  bodyName: string | undefined;
}

export function ResponseBodyPanel({ holder, bodyName }: ResponseBodyPanelProps) {
  const { hrefOf } = usePanelNavigation();
  const listTitle = `Custom response bodies for ${holder.key.name}`;
  return (
    <PanelBody back={{ text: listTitle, panel: LIST_PANEL }}>
      <RuleHolderState holder={holder} needsFreshState>
        {(detail) => (
          <OpenedForm openedWith={detail}>
            {(openedWith) =>
              bodyName === undefined || openedWith.document.CustomResponseBodies?.[bodyName] ? (
                <ResponseBodyForm holder={holder} openedWith={openedWith} bodyName={bodyName} />
              ) : (
                <NotFoundState
                  title="Custom response body not found"
                  message={`There is no custom response body ${bodyName}. It may have been deleted.`}
                  backHref={hrefOf(LIST_PANEL)}
                  backText={listTitle}
                />
              )
            }
          </OpenedForm>
        )}
      </RuleHolderState>
    </PanelBody>
  );
}
