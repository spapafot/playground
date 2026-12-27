import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { API_BASE_PATH } from '../../../api/client';
import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  API,
  BUILT_IN_BROWSER,
  BUILT_IN_CODE_INTERPRETER,
  CREATED_AT,
} from '../tools/tools-test-data';
import { sessionApiPaths } from './tool-sessions-api';
import type { CodeSession, ToolSession } from './tool-sessions-types';

const BROWSER_ID = 'aws.browser.v1';
const CODE_INTERPRETER_ID = 'aws.codeinterpreter.v1';
const BROWSER_SESSIONS = API_BASE_PATH + sessionApiPaths.sessions('browser', BROWSER_ID);
const CODE_SESSIONS =
  API_BASE_PATH + sessionApiPaths.sessions('code-interpreter', CODE_INTERPRETER_ID);
const CODE_SESSION_URL = `/bedrock-agentcore/code-interpreter/${CODE_INTERPRETER_ID}/sessions/s1`;

function toolSession(overrides: Partial<ToolSession> = {}): ToolSession {
  return {
    id: 's1',
    name: 'research',
    status: 'READY',
    createdAt: CREATED_AT,
    lastUpdatedAt: CREATED_AT,
    ...overrides,
  };
}

function codeSession(overrides: Partial<CodeSession> = {}): CodeSession {
  return { ...toolSession(), timeoutSeconds: 900, ...overrides };
}

const BROWSER_ROUTE = {
  [API.browser(BROWSER_ID)]: {
    body: {
      browser: {
        ...BUILT_IN_BROWSER,
        networkMode: 'PUBLIC',
        executionRoleArn: null,
        recording: null,
      },
    },
  },
};
const CODE_INTERPRETER_ROUTE = {
  [API.codeInterpreter(CODE_INTERPRETER_ID)]: {
    body: { codeInterpreter: BUILT_IN_CODE_INTERPRETER },
  },
};

describe('Sessions of a browser', () => {
  it('should stop a running session, but not one that has ended', async () => {
    // Arrange
    const user = userEvent.setup();
    let status = 'READY';
    const fetchMock = mockApi({
      ...BROWSER_ROUTE,
      [BROWSER_SESSIONS]: () => ({
        body: {
          sessions: [toolSession({ status }), toolSession({ id: 's2', status: 'TERMINATED' })],
        },
      }),
      [`POST ${BROWSER_SESSIONS}/s1/stop`]: () => {
        status = 'TERMINATED';
        return { status: 204 };
      },
    });
    renderApp(`/bedrock-agentcore/browser/${BROWSER_ID}`);
    const ended = await screen.findByRole('row', { name: /s2/ });

    // Act and assert
    await user.click(within(ended).getByRole('radio'));
    const stop = screen.getByRole('button', { name: 'Stop' });
    expect(stop).toHaveAttribute('aria-disabled', 'true');
    await user.click(within(screen.getByRole('row', { name: /s1/ })).getByRole('radio'));
    await user.click(stop);
    expect(await screen.findByText('Session s1 was stopped.')).toBeVisible();
    await waitFor(() => expect(stop).toHaveAttribute('aria-disabled', 'true'));
    expect(stop).toHaveFocus();
    expect(getRequestBodies(fetchMock, 'POST', `${BROWSER_SESSIONS}/s1/stop`)).toHaveLength(1);
  });

  it('should start a session with a name and a timeout', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...BROWSER_ROUTE,
      [BROWSER_SESSIONS]: { body: { sessions: [] } },
      [`POST ${BROWSER_SESSIONS}`]: { status: 201, body: { session: { id: 's3' } } },
    });
    renderApp(`/bedrock-agentcore/browser/${BROWSER_ID}`);
    await screen.findByText('No sessions to display.');
    await user.click(screen.getAllByRole('button', { name: 'Start session' })[0]!);
    const dialog = within(await screen.findByRole('dialog', { name: 'Start session' }));
    const timeout = dialog.getByRole('textbox', { name: 'Session timeout' });

    // Act and assert
    expect(timeout).toHaveValue('3600');
    await user.type(dialog.getByRole('textbox', { name: /Session name/ }), 'shop');
    await user.clear(timeout);
    await user.type(timeout, '59');
    await user.click(dialog.getByRole('button', { name: 'Start session' }));
    expect(dialog.getByText('Enter a whole number from 60 to 28800.')).toBeVisible();
    await user.clear(timeout);
    await user.type(timeout, '120');
    await user.click(dialog.getByRole('button', { name: 'Start session' }));
    expect(await screen.findByText('Session s3 was started.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', BROWSER_SESSIONS)).toEqual([
      { name: 'shop', timeoutSeconds: 120 },
    ]);
  });

  it('should show in the dialog why a session was not started', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      ...BROWSER_ROUTE,
      [BROWSER_SESSIONS]: { body: { sessions: [] } },
      [`POST ${BROWSER_SESSIONS}`]: {
        status: 409,
        body: { error: { code: 'ConflictException', message: 'Too many sessions.' } },
      },
    });
    renderApp(`/bedrock-agentcore/browser/${BROWSER_ID}`);
    await screen.findByText('No sessions to display.');
    await user.click(screen.getAllByRole('button', { name: 'Start session' })[0]!);
    const dialog = within(await screen.findByRole('dialog', { name: 'Start session' }));

    // Act
    await user.click(dialog.getByRole('button', { name: 'Start session' }));

    // Assert
    expect(await dialog.findByText('Too many sessions.')).toBeVisible();
  });
});

describe('Sessions of the code interpreter', () => {
  it('should open the page of a session that was started', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      ...CODE_INTERPRETER_ROUTE,
      [CODE_SESSIONS]: { body: { sessions: [] } },
      [`POST ${CODE_SESSIONS}`]: { status: 201, body: { session: { id: 's1' } } },
      [`${CODE_SESSIONS}/s1`]: { body: { session: codeSession({ name: null }) } },
    });
    renderApp(`/bedrock-agentcore/code-interpreter/${CODE_INTERPRETER_ID}`);
    await screen.findByText('No sessions to display.');

    // Act
    await user.click(screen.getAllByRole('button', { name: 'Start session' })[0]!);
    const dialog = within(await screen.findByRole('dialog', { name: 'Start session' }));
    expect(dialog.getByRole('textbox', { name: 'Session timeout' })).toHaveValue('900');
    await user.click(dialog.getByRole('button', { name: 'Start session' }));

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: 's1' })).toBeVisible();
    expect(await screen.findByText('900 seconds')).toBeVisible();
  });

  it('should run code and show what it printed as text', async () => {
    // Arrange
    const user = userEvent.setup();
    const result = {
      output: '<b>42</b>\n',
      errorOutput: 'careful\n',
      exitCode: 0,
      durationMs: 12.4,
      isError: false,
    };
    const fetchMock = mockApi({
      ...CODE_INTERPRETER_ROUTE,
      [`${CODE_SESSIONS}/s1`]: { body: { session: codeSession() } },
      [`POST ${CODE_SESSIONS}/s1/invocations`]: { body: { result } },
    });
    renderApp(CODE_SESSION_URL);
    const editor = await screen.findByLabelText('Code');

    // Act
    await user.click(screen.getByRole('button', { name: 'Run' }));
    expect(screen.getByText('Enter the code to run.')).toBeVisible();
    fireEvent.change(editor, { target: { value: 'print("<b>42</b>")' } });
    await user.click(screen.getByRole('button', { name: 'Run' }));

    // Assert
    expect(await screen.findByLabelText('Output')).toHaveTextContent('<b>42</b>');
    expect(screen.getByLabelText('Error output')).toHaveTextContent('careful');
    expect(screen.getByText('12 ms')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', `${CODE_SESSIONS}/s1/invocations`)).toEqual([
      { language: 'PYTHON', code: 'print("<b>42</b>")' },
    ]);
  });

  it('should say that code printed nothing, without a warning of React', async () => {
    // Arrange
    const user = userEvent.setup();
    const consoleError = vi.spyOn(console, 'error');
    const result = { output: '', errorOutput: '', exitCode: 0, durationMs: 1, isError: false };
    mockApi({
      ...CODE_INTERPRETER_ROUTE,
      [`${CODE_SESSIONS}/s1`]: { body: { session: codeSession() } },
      [`POST ${CODE_SESSIONS}/s1/invocations`]: { body: { result } },
    });
    renderApp(CODE_SESSION_URL);
    fireEvent.change(await screen.findByLabelText('Code'), { target: { value: 'x = 1' } });

    // Act
    await user.click(screen.getByRole('button', { name: 'Run' }));

    // Assert
    expect(await screen.findByText('The code printed nothing.')).toBeVisible();
    expect(consoleError).not.toHaveBeenCalled();
  });

  it('should keep the code and say that the session has ended when a run is refused', async () => {
    // Arrange
    const user = userEvent.setup();
    let hasEnded = false;
    mockApi({
      ...CODE_INTERPRETER_ROUTE,
      [`${CODE_SESSIONS}/s1`]: () => ({
        body: { session: codeSession({ status: hasEnded ? 'TERMINATED' : 'READY' }) },
      }),
      [`POST ${CODE_SESSIONS}/s1/invocations`]: () => {
        hasEnded = true;
        return {
          status: 400,
          body: { error: { code: 'ValidationException', message: 'Session s1 is not active' } },
        };
      },
    });
    renderApp(CODE_SESSION_URL);
    fireEvent.change(await screen.findByLabelText('Code'), { target: { value: 'print(1)' } });

    // Act
    await user.click(screen.getByRole('button', { name: 'Run' }));

    // Assert
    expect(await screen.findByText('This session has ended')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Run' })).toBeDisabled();
    expect(screen.getByLabelText('Code')).toHaveValue('print(1)');
    expect(screen.getByText('Session s1 is not active')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Stop session' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('should say that a session does not exist', async () => {
    mockApi({
      ...CODE_INTERPRETER_ROUTE,
      [`${CODE_SESSIONS}/s1`]: {
        status: 404,
        body: { error: { code: 'ResourceNotFoundException', message: 'Session not found' } },
      },
    });
    renderApp(CODE_SESSION_URL);
    expect(await screen.findByText('Session not found')).toBeVisible();
  });
});
