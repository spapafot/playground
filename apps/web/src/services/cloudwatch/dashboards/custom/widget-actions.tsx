import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import { useRef, useState } from 'react';

import type { JsonObject } from '../json-values';
import { isFunctionEndpoint, type CustomWidgetResult } from './custom-widget';
import type { WidgetActionHandler } from './CustomWidgetFrame';
import { CustomWidgetResultView } from './CustomWidgetResultView';
import { parseActionParams, type WidgetAction, type WidgetFormValues } from './widget-html';

/** Pixels for HTML in an action's pop-up. */
const POPUP_HEIGHT = 400;

export type ActionOutcome =
  | { status: 'loading' }
  | { status: 'failed'; message: string }
  | { status: 'done'; result: CustomWidgetResult };

export type CallActionFunction = (
  endpoint: string,
  params: JsonObject,
  forms: WidgetFormValues,
) => Promise<CustomWidgetResult>;

async function outcomeOf(
  action: WidgetAction,
  forms: WidgetFormValues,
  callFunction: CallActionFunction,
): Promise<ActionOutcome> {
  if (action.action === 'html') {
    return { status: 'done', result: { kind: 'html', content: action.content } };
  }
  if (!isFunctionEndpoint(action.endpoint)) {
    return {
      status: 'failed',
      message:
        action.endpoint === ''
          ? 'The action names no Lambda function to call.'
          : `"${action.endpoint}" is not a Lambda function name or ARN.`,
    };
  }
  const params = parseActionParams(action.content);
  if (params === null) {
    return { status: 'failed', message: "The action's parameters are not a JSON object." };
  }
  try {
    return { status: 'done', result: await callFunction(action.endpoint, params, forms) };
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return { status: 'failed', message: `${action.endpoint} could not be called: ${reason}` };
  }
}

interface PendingAction {
  action: WidgetAction;
  forms: WidgetFormValues;
}

/**
 * Runs a widget's cwdb-action elements: after the confirmation they ask for, an html action shows
 * its own HTML and a call action what its function answers, in a pop-up or in place of the
 * widget's content. `widgetVersion` changes when the widget calls its own function again, which
 * puts back the function's content.
 */
export function useWidgetActions(callFunction: CallActionFunction, widgetVersion: number) {
  const [widgetState, setWidgetState] = useState<{
    version: number;
    outcome: ActionOutcome;
  } | null>(null);
  const [popup, setPopup] = useState<ActionOutcome | null>(null);
  const [pending, setPending] = useState<PendingAction | null>(null);
  // Only the latest action's answer is shown, in the pop-up and in the widget
  const latestRun = useRef({ popup: 0, widget: 0 });

  async function run({ action, forms }: PendingAction) {
    const display = action.display;
    latestRun.current[display] += 1;
    const runId = latestRun.current[display];
    const show = (outcome: ActionOutcome) => {
      if (runId !== latestRun.current[display]) return;
      if (display === 'popup') setPopup(outcome);
      else setWidgetState({ version: widgetVersion, outcome });
    };
    show({ status: 'loading' });
    show(await outcomeOf(action, forms, callFunction));
  }

  const onAction: WidgetActionHandler = (action, forms) => {
    if (action.confirmation !== '') setPending({ action, forms });
    else void run({ action, forms });
  };

  return {
    widgetOutcome: widgetState?.version === widgetVersion ? widgetState.outcome : null,
    popup,
    pending,
    onAction,
    confirm: () => {
      if (pending === null) return;
      setPending(null);
      void run(pending);
    },
    cancel: () => setPending(null),
    closePopup: () => setPopup(null),
  };
}

export type WidgetActions = ReturnType<typeof useWidgetActions>;

interface ActionOutcomeViewProps {
  outcome: ActionOutcome;
  title: string;
  height: number;
  onAction: WidgetActionHandler;
}

export function ActionOutcomeView({ outcome, title, height, onAction }: ActionOutcomeViewProps) {
  if (outcome.status === 'loading') {
    return <StatusIndicator type="loading">Calling the function</StatusIndicator>;
  }
  if (outcome.status === 'failed') {
    return (
      <Alert type="error" header="The action could not be run.">
        {outcome.message}
      </Alert>
    );
  }
  return (
    <CustomWidgetResultView
      result={outcome.result}
      title={title}
      height={height}
      onAction={onAction}
    />
  );
}

/** The confirmation an action asks for and the pop-up that shows an action's answer. */
export function WidgetActionModals({ title, actions }: { title: string; actions: WidgetActions }) {
  return (
    <>
      {actions.popup !== null && (
        <Modal
          visible
          size="large"
          header={title}
          onDismiss={actions.closePopup}
          footer={
            <Box float="right">
              <Button onClick={actions.closePopup}>Close</Button>
            </Box>
          }
        >
          <ActionOutcomeView
            outcome={actions.popup}
            title={title}
            height={POPUP_HEIGHT}
            onAction={actions.onAction}
          />
        </Modal>
      )}
      {actions.pending !== null && (
        <Modal
          visible
          header="Confirm action"
          onDismiss={actions.cancel}
          footer={
            <Box float="right">
              <SpaceBetween direction="horizontal" size="xs">
                <Button variant="link" onClick={actions.cancel}>
                  Cancel
                </Button>
                <Button variant="primary" onClick={actions.confirm}>
                  Confirm
                </Button>
              </SpaceBetween>
            </Box>
          }
        >
          {actions.pending.action.confirmation}
        </Modal>
      )}
    </>
  );
}
