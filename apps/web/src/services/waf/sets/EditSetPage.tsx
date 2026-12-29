import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { type FormEvent, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { useEditForm } from '../../../api/use-edit-form';
import { ChangedFieldsAlert } from '../../../components/ChangedFieldsAlert';
import { FormActions } from '../../../components/FormActions';
import { OpenedForm } from '../../../components/OpenedForm';
import { useFormFlash } from '../../../shell/use-form-flash';
import { errorsOfChanges } from '../../../utils/edited-form';
import { SCOPE_LABELS } from '../waf-labels';
import { wafKeyFromParams } from '../waf-paths';
import { useWafSave, wafKeys } from '../waf-queries';
import { ADDRESS_VERSION_LABELS } from './addresses';
import { EntryFields, EntryModeControl, initialEntryMode } from './EntryFields';
import {
  contentOf,
  describeSet,
  findSetErrors,
  hasSetErrors,
  reapplySetDraft,
  type SetErrors,
  toSetContent,
  toSetDraft,
} from './set-draft';
import type { SetContent, SetKind, StoredSet } from './set-kinds';
import { SetState } from './SetState';

interface EditSetFormProps {
  kind: SetKind;
  openedWith: StoredSet;
}

function EditSetForm({ kind, openedWith }: EditSetFormProps) {
  const { texts, paths } = kind;
  const navigate = useNavigate();
  const { reportFailure, reportSuccess } = useFormFlash(`edit-${kind.collection}`);
  const form = useEditForm(wafKeys.detail(kind.collection, openedWith), openedWith, toSetDraft, {
    reapply: (opened, current, reopened) => reapplySetDraft(kind, opened, current, reopened),
    describe: describeSet,
  });
  const { state: set, values, change } = form;
  const save = useWafSave((content: SetContent) =>
    kind.update(openedWith, content, contentOf(set)),
  );
  const [mode, setMode] = useState(() => initialEntryMode(openedWith.entries));
  const [showErrors, setShowErrors] = useState(false);
  const errors = errorsOfChanges(
    findSetErrors(kind, values, set.addressVersion),
    values,
    form.opened,
    { entryErrors: ['entries'] },
  );
  const shownErrors: SetErrors = showErrors ? errors : {};

  function submit(event: FormEvent): void {
    event.preventDefault();
    setShowErrors(true);
    if (hasSetErrors(errors)) return;
    save.mutate(toSetContent(kind, values), {
      onSuccess: () => {
        reportSuccess(`The ${kind.label} ${set.name} was saved.`);
        navigate(paths.set(set));
      },
      onError: (error) => {
        if (!form.reloadAfter(error)) reportFailure(error, `Failed to save ${set.name}`);
      },
    });
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={<Header variant="h1">{`Edit ${set.name}`}</Header>}
        actions={
          <FormActions
            submitLabel="Save"
            isSubmitting={save.isPending}
            onCancel={() => navigate(paths.set(set))}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">{texts.settingsTitle}</Header>}>
            <SpaceBetween size="l">
              <FormField label={texts.nameLabel}>
                <Input value={set.name} disabled />
              </FormField>
              <FormField label="Scope">
                <Input value={SCOPE_LABELS[set.scope]} disabled />
              </FormField>
              <FormField
                label={
                  <>
                    Description - <i>optional</i>
                  </>
                }
                errorText={shownErrors.description}
              >
                <Textarea
                  value={values.description}
                  placeholder="Enter description"
                  onChange={({ detail }) => change({ description: detail.value })}
                />
              </FormField>
              {set.addressVersion && (
                <FormField label="IP version">
                  <Input value={ADDRESS_VERSION_LABELS[set.addressVersion]} disabled />
                </FormField>
              )}
            </SpaceBetween>
          </Container>
          <Container
            header={
              <Header
                variant="h2"
                description={texts.entriesEditDescription}
                actions={
                  <EntryModeControl
                    kind={kind}
                    mode={mode}
                    entries={values.entries}
                    onChange={setMode}
                  />
                }
              >
                {texts.entries}
              </Header>
            }
          >
            <EntryFields
              kind={kind}
              mode={mode}
              entries={values.entries}
              errors={shownErrors}
              onChange={(entries) => change({ entries })}
            />
          </Container>
          {form.hasChanged && (
            <ChangedFieldsAlert
              setting={`The ${kind.label}`}
              replaced={form.replaced}
              notes={['What was added or removed elsewhere is in the list above.']}
            />
          )}
        </SpaceBetween>
      </Form>
    </form>
  );
}

export function EditSetPage({ kind }: { kind: SetKind }) {
  const setKey = wafKeyFromParams(useParams());
  return (
    <SetState kind={kind} setKey={setKey} needsFreshState>
      {(set) => (
        <OpenedForm openedWith={set}>
          {(openedWith) => <EditSetForm kind={kind} openedWith={openedWith} />}
        </OpenedForm>
      )}
    </SetState>
  );
}
