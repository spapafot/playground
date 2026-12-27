import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import CopyToClipboard from '@cloudscape-design/components/copy-to-clipboard';
import Popover from '@cloudscape-design/components/popover';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import type { ReactNode } from 'react';

import type { ModelSelection } from '../../components/model-selection';
import { formatCount, formatLatency } from '../catalog-format';
import type { ReplyUsage } from '../catalog-types';
import { ChatScrollArea } from './ChatScrollArea';
import { ChatTranscript } from './ChatTranscript';
import { ClearChatIcon } from './playground-icons';
import { isChatRunning, lastUsage, type PlaygroundChat, transcriptText } from './playground-chat';
import { hasSettingsErrors, validatePlaygroundSettings } from './playground-settings';
import { PlaygroundSettings } from './PlaygroundSettings';

/** The console's value for a metric before the first response. */
const NO_METRIC = '---';

interface MetricProps {
  label: string;
  help: string;
  value: string | null;
}

/** One of the "Input", "Output" and "Latency" readings of the last response. */
function Metric({ label, help, value }: MetricProps) {
  return (
    <div className="bedrock-playground__metric">
      <Popover triggerType="text" size="small" dismissButton={false} content={help}>
        {label}
      </Popover>
      : <span>{value ?? NO_METRIC}</span>
    </div>
  );
}

function ModelMetrics({ usage }: { usage: ReplyUsage | null }) {
  return (
    <div className="bedrock-playground__metrics">
      <Metric
        label="Input"
        help="The number of input tokens of the last response."
        value={usage ? formatCount(usage.inputTokens) : null}
      />
      <Metric
        label="Output"
        help="The number of tokens the model generated in the last response."
        value={usage ? formatCount(usage.outputTokens) : null}
      />
      <Metric
        label="Latency"
        help="The time the model took to return the last response."
        value={usage ? formatLatency(usage.latencyMs) : null}
      />
    </div>
  );
}

interface ChatPaneProps {
  chat: PlaygroundChat;
  /** The chosen model; null shows the "Select model" button in place of the chat. */
  selection: ModelSelection | null;
  /** One of several panes side by side: the configurations then open above the chat. */
  isCompared: boolean;
  onChange: (change: Partial<PlaygroundChat>) => void;
  onSelectModel: () => void;
  /** Leaves the comparison; without it the pane stays. */
  onRemove?: () => void;
  /** Below the chat, for the prompt of a single one. */
  children?: ReactNode;
}

/** One chat of the playground: the control bar of its model, the chat and the configurations. */
export function ChatPane({
  chat,
  selection,
  isCompared,
  onChange,
  onSelectModel,
  onRemove,
  children,
}: ChatPaneProps) {
  const { settings, turns, isConfigurationOpen } = chat;
  const isRunning = isChatRunning(chat);
  const settingsErrors = validatePlaygroundSettings(settings);
  const isEmpty = turns.length === 0;
  const removeButton = onRemove && (
    <Button
      variant="icon"
      iconName="close"
      ariaLabel="Remove model"
      disabled={isRunning}
      onClick={onRemove}
    />
  );

  if (!selection) {
    return (
      <>
        <div className="bedrock-playground__control-bar">
          <div className="bedrock-playground__spacer" />
          {removeButton}
        </div>
        <div className="bedrock-playground__no-model">
          <SpaceBetween size="m" alignItems="center">
            <Box variant="h2">Select a model to get started</Box>
            <Button onClick={onSelectModel}>Select model</Button>
          </SpaceBetween>
        </div>
      </>
    );
  }

  const metrics = <ModelMetrics usage={lastUsage(chat)} />;
  const configurationsArea = isConfigurationOpen && (
    <div className="bedrock-playground__configurations">
      <PlaygroundSettings
        selection={selection}
        form={settings}
        errors={settingsErrors}
        isRunning={isRunning}
        onChange={(nextSettings) => onChange({ settings: nextSettings })}
        onChangeModel={onSelectModel}
      />
    </div>
  );
  return (
    <>
      <div className="bedrock-playground__control-bar">
        <Button
          variant="icon"
          iconName="sliders"
          ariaLabel={isConfigurationOpen ? 'Close configurations' : 'Open configurations'}
          ariaExpanded={isConfigurationOpen}
          onClick={() => onChange({ isConfigurationOpen: !isConfigurationOpen })}
        />
        <h2 className="bedrock-playground__model-name">{selection.model.modelName}</h2>
        {!isConfigurationOpen && hasSettingsErrors(settingsErrors) && (
          <StatusIndicator type="error">Check the configurations</StatusIndicator>
        )}
        <div className="bedrock-playground__spacer" />
        {!isCompared && metrics}
        <div role="toolbar" aria-label="Control bar buttons" className="bedrock-playground__tools">
          <Button
            variant="icon"
            iconSvg={<ClearChatIcon />}
            ariaLabel="Clear"
            disabled={isEmpty || isRunning}
            onClick={() => onChange({ turns: [] })}
          />
          <CopyToClipboard
            variant="icon"
            textToCopy={transcriptText(chat)}
            copyButtonAriaLabel="Copy playground chat/text"
            copySuccessText="Chat copied"
            copyErrorText="Chat failed to copy"
            disabled={isEmpty}
          />
          {removeButton}
        </div>
        {/* A narrow column has no room for them next to the buttons */}
        {isCompared && metrics}
      </div>
      <div
        className={
          isConfigurationOpen && !isCompared
            ? 'bedrock-playground__body bedrock-playground__body--with-configurations'
            : 'bedrock-playground__body'
        }
      >
        {isCompared && configurationsArea}
        <div className="bedrock-playground__conversation">
          <ChatScrollArea
            ariaLabel={`Chat with ${selection.model.modelName}`}
            turnCount={turns.length}
          >
            <ChatTranscript turns={turns} />
          </ChatScrollArea>
          {children}
        </div>
        {!isCompared && configurationsArea}
      </div>
    </>
  );
}
