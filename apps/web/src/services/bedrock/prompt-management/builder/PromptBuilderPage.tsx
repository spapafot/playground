import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import Form from '@cloudscape-design/components/form';
import Grid from '@cloudscape-design/components/grid';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { freshData } from '../../../../api/fresh-data';
import { saveFailure, useLoadedState } from '../../../../api/use-loaded-state';
import { ChangedElsewhereAlert } from '../../../../components/ChangedElsewhereAlert';
import { DoubleClickGuard } from '../../../../components/DoubleClickGuard';
import { JsonBlock } from '../../../../components/JsonBlock';
import { LoadingState } from '../../../../components/LoadingState';
import { NotFoundState } from '../../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { useNotifications } from '../../../../shell/notifications';
import { isMissingResource } from '../../bedrock-errors';
import { CreatePromptVersionModal } from '../CreatePromptVersionModal';
import {
  changedPromptFields,
  hasPromptErrors,
  promptParts,
  validatePromptForm,
  valuesFromPrompt,
  withCachedPart,
  type PromptFormValues,
} from '../prompt-form';
import { cachingLabel, roleLabel, toolChoiceLabel, toolsText } from '../prompt-format';
import { promptPaths } from '../prompt-paths';
import { promptKeys, usePrompt, useUpdatePrompt } from '../prompt-queries';
import type { Prompt, PromptChanges, PromptParts, PromptSettings } from '../prompt-types';
import { PromptConfigurationsPane } from './PromptConfigurationsPane';
import { PromptMessagesPane } from './PromptMessagesPane';
import { PromptTestPanel } from './PromptTestPanel';
import { usePromptTest, type PromptTest } from './use-prompt-test';

const PANES_GRID = [{ colspan: { default: 12, m: 7 } }, { colspan: { default: 12, m: 5 } }];

/** The stored settings that the next save replaces, one per line. */
function replacedSettingsText(stored: PromptSettings, desired: PromptSettings): string {
  const labels: Record<keyof PromptSettings, string> = {
    modelId: 'Model',
    agentArn: 'Agent',
    temperature: 'Temperature',
    topP: 'Top P',
    maxTokens: 'Maximum length',
    stopSequences: 'Stop sequences',
    additionalModelRequestFields: 'Additional model request fields',
  };
  return (Object.keys(labels) as (keyof PromptSettings)[])
    .filter((setting) => !isSamePart(stored[setting], desired[setting]))
    .map((setting) => {
      const value = stored[setting];
      const text = typeof value === 'object' && value !== null ? JSON.stringify(value) : value;
      return `${labels[setting]}: ${text ?? 'None'}`;
    })
    .join('\n');
}

function isSamePart(first: unknown, second: unknown): boolean {
  return JSON.stringify(first) === JSON.stringify(second);
}

function storedMessagesText({ template }: PromptParts): string {
  if (!template) return 'None';
  return [
    ...(template.system ? [`System: ${template.system}`] : []),
    ...template.messages.map(({ role, text }) => `${roleLabel(role)}: ${text}`),
  ].join('\n');
}

function storedToolsText({ toolConfiguration: { tools, toolChoice } }: PromptParts): string {
  if (tools.length === 0) return 'None';
  return `Tool choice: ${toolChoiceLabel(toolChoice)}\n${toolsText(tools)}`;
}

interface ChangedPromptAlertProps {
  opened: PromptParts;
  stored: PromptParts;
  changes: PromptChanges;
}

/** Shows every part that the next save replaces with the one of this form. */
function ChangedPromptAlert({ opened, stored, changes }: ChangedPromptAlertProps) {
  const isReplaced = (part: keyof PromptParts) =>
    changes[part] !== undefined && !isSamePart(opened[part], stored[part]);
  return (
    <ChangedElsewhereAlert setting="The prompt">
      Saving again replaces the following with what this form holds. Stored now:
      <SpaceBetween size="s">
        {isReplaced('template') && (
          <JsonBlock text={storedMessagesText(stored)} label="Stored messages" />
        )}
        {changes.settings && isReplaced('settings') && (
          <JsonBlock
            text={replacedSettingsText(stored.settings, changes.settings)}
            label="Stored configurations"
          />
        )}
        {isReplaced('toolConfiguration') && (
          <JsonBlock text={storedToolsText(stored)} label="Stored tools" />
        )}
        {isReplaced('caching') && (
          <JsonBlock
            text={`Prompt caching: ${cachingLabel(stored.caching)}`}
            label="Stored prompt caching"
          />
        )}
      </SpaceBetween>
    </ChangedElsewhereAlert>
  );
}

interface PromptBuilderFormProps {
  prompt: Prompt;
  test: PromptTest;
  onSaved: (prompt: Prompt) => void;
}

function PromptBuilderForm({ prompt, test, onSaved }: PromptBuilderFormProps) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const updatePrompt = useUpdatePrompt(prompt.id);
  // Kept from the start: a background refetch must not make a change from elsewhere look like the
  // user's own
  const [opened] = useState(prompt);
  const loadedPrompt = useLoadedState(promptKeys.draft(prompt.id), prompt);
  const [values, setValues] = useState(() => valuesFromPrompt(prompt));
  // Errors stay hidden until the first save or run, then follow every edit
  const [isChecked, setIsChecked] = useState(false);
  const [isCreatingVersion, setIsCreatingVersion] = useState(false);
  const errors = validatePromptForm(values, opened);
  const shownErrors = isChecked ? errors : null;
  const ownChanges = changedPromptFields(opened, values);
  const hasChanges = Object.keys(ownChanges).length > 0;
  const changes = loadedPrompt.hasChanged
    ? withCachedPart(ownChanges, values, promptParts(loadedPrompt.state))
    : ownChanges;
  const failure = saveFailure(updatePrompt.error, 'Failed to save the draft');

  function change(update: Partial<PromptFormValues>): void {
    setValues((current) => ({ ...current, ...update }));
  }

  function checkPrompt(): boolean {
    setIsChecked(true);
    return !hasPromptErrors(errors);
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    if (!checkPrompt()) return;
    if (!hasChanges) {
      notify({ type: 'info', content: 'The draft has no changes to save.' });
      return;
    }
    updatePrompt.mutate(
      { ...changes, loaded: promptParts(loadedPrompt.state) },
      {
        onSuccess: (saved) => {
          notify({ type: 'success', content: `Draft of ${saved.name} saved.` });
          onSaved(saved);
        },
        onError: (error) => loadedPrompt.reloadAfter(error),
      },
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={
          <Header variant="h1" description={prompt.description ?? undefined}>
            {prompt.name}
          </Header>
        }
        errorText={failure?.content}
        actions={
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              variant="link"
              formAction="none"
              onClick={() => navigate(promptPaths.prompt(prompt.id))}
            >
              Exit
            </Button>
            <Button
              formAction="none"
              disabled={hasChanges || !opened.template}
              disabledReason="Save the draft first. A version is a snapshot of the saved draft."
              onClick={() => setIsCreatingVersion(true)}
            >
              Create version
            </Button>
            <DoubleClickGuard>
              <Button variant="primary" loading={updatePrompt.isPending}>
                Save draft
              </Button>
            </DoubleClickGuard>
          </SpaceBetween>
        }
      >
        <SpaceBetween size="l">
          <Grid gridDefinition={PANES_GRID}>
            <SpaceBetween size="l">
              <PromptMessagesPane
                values={values}
                errors={shownErrors}
                isReadOnly={opened.template?.hasOtherContent ?? false}
                onChange={change}
              />
              <PromptTestPanel
                values={values}
                agentArn={opened.agentArn}
                test={test}
                checkPrompt={checkPrompt}
              />
            </SpaceBetween>
            <PromptConfigurationsPane
              values={values}
              errors={shownErrors}
              agentArn={opened.agentArn}
              onChange={change}
            />
          </Grid>
          {isChecked && hasPromptErrors(errors) && (
            <Alert type="error">Correct the fields that show an error.</Alert>
          )}
          {loadedPrompt.hasChanged && (
            <ChangedPromptAlert
              opened={promptParts(opened)}
              stored={promptParts(loadedPrompt.state)}
              changes={changes}
            />
          )}
        </SpaceBetween>
      </Form>
      {isCreatingVersion && (
        <CreatePromptVersionModal prompt={prompt} onDismiss={() => setIsCreatingVersion(false)} />
      )}
    </form>
  );
}

function PromptBuilder({ prompt }: { prompt: Prompt }) {
  const test = usePromptTest();
  // A saved draft is what the form then starts from. The test window keeps its values.
  const [saved, setSaved] = useState({ prompt, count: 0 });
  return (
    <PromptBuilderForm
      key={saved.count}
      prompt={saved.prompt}
      test={test}
      onSaved={(savedPrompt) =>
        setSaved(({ count }) => ({ prompt: savedPrompt, count: count + 1 }))
      }
    />
  );
}

/** Prompt builder, built without a capture from the steps in the AWS documentation. */
export function PromptBuilderPage() {
  const { promptId = '' } = useParams();
  const query = usePrompt(promptId);
  const { error, refetch } = query;
  const prompt = freshData(query);

  if (isMissingResource(error)) {
    return (
      <NotFoundState
        title="Prompt not found"
        message={`No prompt has the ID ${promptId}.`}
        backHref={promptPaths.list}
        backText="View prompts"
      />
    );
  }
  if (prompt) return <PromptBuilder prompt={prompt} />;
  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="prompt" onRetry={() => void refetch()} />
    );
  }
  return <LoadingState text="Loading prompt" />;
}
