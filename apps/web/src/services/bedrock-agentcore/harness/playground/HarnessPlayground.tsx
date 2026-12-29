import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import '../harness-chat.css';
import { PaneLayout } from '../../../../components/PaneLayout';
import { usePanes } from '../../../../components/use-panes';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { hasErrors } from '../../../bedrock/components/form-errors';
import { harnessPaths } from '../harness-paths';
import { useHarnesses } from '../harness-queries';
import type { Harness, HarnessOverrides } from '../harness-types';
import {
  type ChatConfigs,
  chatConfigsFrom,
  chatOverrides,
  validateChatConfigs,
} from './chat-configs';
import { ChatPane } from './ChatPane';
import { type ConfigSection, ConfigsPane } from './ConfigsPane';
import { type HarnessChat, useHarnessChat } from './use-harness-chat';

/** Both panes need this width. In a narrower window the menu switches between them. */
const MIN_WIDTH_PX = 700;
const CONFIGS_SHARE = 0.3;
/** The limits of InvokeHarness. The session ID of an agent can have up to 256 characters. */
const MIN_SESSION_ID_LENGTH = 33;
const MAX_SESSION_ID_LENGTH = 100;
const ALL_SECTIONS: readonly ConfigSection[] = ['model', 'tools', 'skills', 'parameters', 'limits'];

function sessionIdError(sessionId: string): string | undefined {
  const { length } = sessionId;
  if (length === 0) return undefined;
  return length >= MIN_SESSION_ID_LENGTH && length <= MAX_SESSION_ID_LENGTH
    ? undefined
    : `Use ${MIN_SESSION_ID_LENGTH} to ${MAX_SESSION_ID_LENGTH} characters.`;
}

function HarnessSelect({ harness }: { harness: Harness }) {
  const navigate = useNavigate();
  const { data: harnesses, isPending, error } = useHarnesses();
  return (
    <Select
      selectedOption={{ value: harness.id, label: harness.name }}
      options={(harnesses ?? []).map(({ id, name }) => ({ value: id, label: name }))}
      filteringType="auto"
      statusType={isPending ? 'loading' : error ? 'error' : 'finished'}
      loadingText="Loading harnesses"
      errorText="The harnesses could not be loaded."
      onChange={({ detail }) =>
        navigate(harnessPaths.testHarness(detail.selectedOption.value ?? harness.id))
      }
    />
  );
}

function NewSessionMenu({ chat }: { chat: HarnessChat }) {
  const { notify } = useNotifications();
  const reportError = useReportError();

  function stopSession(): void {
    chat.stop?.({
      onStopped: (sessionId) =>
        notify({ type: 'success', content: `Session ${sessionId} stopped.` }),
      onError: (error) => reportError(error, 'Failed to stop the session'),
    });
  }

  return (
    <ButtonDropdown
      loading={chat.isStopping}
      items={[
        {
          id: 'keep',
          text: 'Keep current session active and create new session',
          secondaryText:
            'The prior session will automatically stop based on the lifecycle configuration you have set. Additional usage costs will apply.',
        },
        {
          id: 'stop',
          text: 'Stop current session and create new session',
          secondaryText:
            'The prior session will stop now (but can be re-activated if re-invoked). No further usage costs will be incurred.',
          disabled: !chat.stop,
        },
      ]}
      onItemClick={({ detail }) => (detail.id === 'stop' ? stopSession() : chat.startNew())}
    >
      New session
    </ButtonDropdown>
  );
}

/** The console's Playground with a harness chosen (docs/screens/agentcore-harness.md). */
export function HarnessPlayground({ harness }: { harness: Harness }) {
  const navigate = useNavigate();
  const [configs, setConfigs] = useState<ChatConfigs>(() => chatConfigsFrom(harness));
  const [openSections, setOpenSections] = useState<readonly ConfigSection[]>(['model']);
  const [isRefused, setIsRefused] = useState(false);
  const chat = useHarnessChat(harness.id);
  const panes = usePanes(MIN_WIDTH_PX, 'main-only');
  const configErrors = validateChatConfigs(configs, harness);
  const sessionError = sessionIdError(chat.sessionId);
  const hasConfigErrors = hasErrors(configErrors);
  const showsConfigs = panes.display !== 'main-only';

  function checkSettings(): { overrides: HarnessOverrides | undefined } | null {
    const isInvalid = hasConfigErrors || sessionError !== undefined;
    setIsRefused(isInvalid);
    if (hasConfigErrors) setOpenSections(ALL_SECTIONS);
    return isInvalid ? null : { overrides: chatOverrides(configs, harness) };
  }

  return (
    <div className="pane-frame pane-frame--with-toolbar">
      <div className="pane-toolbar">
        <div className="agentcore-chat-toolbar-field">
          <FormField label="Harness" stretch>
            <HarnessSelect harness={harness} />
          </FormField>
        </div>
        <div className="agentcore-chat-toolbar-field">
          <FormField label="Session ID" errorText={isRefused && sessionError} stretch>
            <Input
              type="search"
              value={chat.sessionId}
              placeholder="Enter session ID"
              clearAriaLabel="Clear session ID"
              disabled={chat.isSending}
              onChange={({ detail }) => chat.setSessionId(detail.value.trim())}
            />
          </FormField>
        </div>
        <NewSessionMenu chat={chat} />
        <div className="pane-toolbar__end">
          <ButtonDropdown
            variant="icon"
            ariaLabel="More actions"
            items={[
              { id: 'configs', text: showsConfigs ? 'Hide configs' : 'Show configs' },
              { id: 'harness', text: 'View Harness details' },
            ]}
            onItemClick={({ detail }) => {
              if (detail.id === 'harness') navigate(harnessPaths.harness(harness.id));
              else panes.toggle(showsConfigs ? 'panel' : 'main');
            }}
          />
        </div>
      </div>
      <div className="pane-frame__panes">
        <PaneLayout
          panelPosition="side-end"
          display={panes.display}
          width={panes.width}
          onWidthChange={panes.onWidthChange}
          panelShare={CONFIGS_SHARE}
          resizeLabel="Resize the configs"
          main={
            <ChatPane
              harness={harness}
              chat={chat}
              refusal={
                isRefused && (hasConfigErrors || sessionError)
                  ? 'The session ID or the configs have values that are not valid.'
                  : undefined
              }
              onSend={checkSettings}
            />
          }
          panel={
            <ConfigsPane
              harness={harness}
              value={configs}
              errors={isRefused ? configErrors : {}}
              openSections={openSections}
              onSectionChange={(section, isOpen) =>
                setOpenSections((current) =>
                  isOpen ? [...current, section] : current.filter((open) => open !== section),
                )
              }
              onChange={(changes) => setConfigs((current) => ({ ...current, ...changes }))}
              onClose={() => panes.toggle('panel')}
            />
          }
        />
      </div>
    </div>
  );
}
