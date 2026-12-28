import { screen, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import {
  errorBody,
  expectErrorInDialog,
  getRequestBodies,
  mockApi,
  renderApp,
} from '../../../test/test-utils';
import {
  CLOCK_TOOL,
  emptyPrompt,
  KMS_KEY_ARN,
  prompt,
  PROMPT_API,
  PROMPT_PATH,
  PROMPTS_API,
  promptSummary,
  WEATHER_TOOL,
} from './prompt-test-data';

const LIST_PATH = '/bedrock/prompt-management';
const VERSIONS_API = `${PROMPT_API}/versions`;

function mockDetails(routes: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    [`GET ${PROMPT_API}`]: { body: { prompt: prompt() } },
    [`GET ${VERSIONS_API}`]: {
      body: { versions: [promptSummary({ version: '1', description: 'First version' })] },
    },
    [`GET ${PROMPT_API}/tags`]: { body: { tags: { team: 'lc' } } },
    ...routes,
  });
}

async function openCreateDialog(user: UserEvent) {
  await user.click((await screen.findAllByRole('button', { name: 'Create prompt' }))[0]!);
  return within(await screen.findByRole('dialog', { name: 'Create prompt' }));
}

describe('Prompt Management pages', () => {
  it('should list the prompts and delete the selected one after a confirmation', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [`GET ${PROMPTS_API}`]: { body: { prompts: [promptSummary()] } },
      [`DELETE ${PROMPT_API}`]: { status: 204 },
    });
    renderApp(LIST_PATH);

    // Act
    await user.click(await screen.findByRole('radio', { name: 'Select lc-prompt' }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete prompt?' });
    await user.type(within(dialog).getByRole('textbox'), 'confirm');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Prompt lc-prompt deleted.')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      PROMPT_API,
      expect.objectContaining({ method: 'DELETE' }),
    );
  });

  it('should open the prompt builder of the selected prompt with Edit', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [`GET ${PROMPTS_API}`]: { body: { prompts: [promptSummary()] } },
      [`GET ${PROMPT_API}`]: { body: { prompt: prompt() } },
    });
    renderApp(LIST_PATH);

    // Act
    await user.click(await screen.findByRole('radio', { name: 'Select lc-prompt' }));
    await user.click(screen.getByRole('button', { name: 'Edit' }));

    // Assert
    expect(await screen.findByRole('heading', { name: 'Test window' })).toBeInTheDocument();
  });

  it('should create a prompt with a KMS key and open the prompt builder', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [`GET ${PROMPTS_API}`]: { body: { prompts: [] } },
      [`POST ${PROMPTS_API}`]: { status: 201, body: { prompt: emptyPrompt() } },
      [`GET ${PROMPT_API}`]: { body: { prompt: emptyPrompt() } },
    });
    renderApp(LIST_PATH);

    // Act
    const dialog = await openCreateDialog(user);
    await user.type(dialog.getByRole('textbox', { name: 'Name' }), 'lc-prompt');
    await user.click(dialog.getByRole('checkbox', { name: /Customize encryption settings/ }));
    await user.click(dialog.getByRole('combobox', { name: 'Choose an AWS KMS key' }));
    await user.paste(KMS_KEY_ARN);
    await user.click(dialog.getByRole('button', { name: 'Create' }));

    // Assert
    expect(await screen.findByRole('heading', { name: 'Test window' })).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', PROMPTS_API)).toEqual([
      { name: 'lc-prompt', kmsKeyArn: KMS_KEY_ARN },
    ]);
  });

  it('should refuse a name with spaces and show in the dialog why a create failed', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [`GET ${PROMPTS_API}`]: { body: { prompts: [] } },
      [`POST ${PROMPTS_API}`]: {
        status: 400,
        body: errorBody('ServiceQuotaExceededException', 'Too many prompts.'),
      },
    });
    renderApp(LIST_PATH);
    const dialog = await openCreateDialog(user);
    const name = dialog.getByRole('textbox', { name: 'Name' });

    // Act
    await user.type(name, 'two words');
    await user.click(dialog.getByRole('button', { name: 'Create' }));
    const isRefused = name.getAttribute('aria-invalid');
    await user.clear(name);
    await user.type(name, 'lc-prompt');
    await user.click(dialog.getByRole('button', { name: 'Create' }));

    // Assert
    expect(isRefused).toBe('true');
    await expectErrorInDialog('Create prompt', {
      header: 'Failed to create prompt',
      message: 'Too many prompts.',
    });
  });

  it('should show the draft, the versions and the tags of a prompt', async () => {
    // Arrange
    const logError = vi.spyOn(console, 'error');
    mockDetails();

    // Act
    renderApp(PROMPT_PATH);

    // Assert
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Prompt details: lc-prompt' }),
    ).toBeInTheDocument();
    // Cloudscape renders the last breadcrumb twice, once to measure it
    const breadcrumbs = within(screen.getByRole('navigation', { name: 'Breadcrumbs' }));
    expect(breadcrumbs.getAllByText('Prompt details: lc-prompt')[0]).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'User message 1' })).toHaveTextContent(
      'Summarize {{topic}}',
    );
    expect(await screen.findByRole('link', { name: 'Version 1' })).toHaveAttribute(
      'href',
      `${PROMPT_PATH}/versions/1`,
    );
    expect(await screen.findByText('team')).toBeInTheDocument();
    expect(logError).not.toHaveBeenCalled();
  });

  it('should show the tools of the draft with their choice and what is cached', async () => {
    // Arrange
    const toolConfiguration = {
      tools: [WEATHER_TOOL, CLOCK_TOOL],
      toolChoice: { type: 'tool' as const, name: 'clock' },
    };
    mockDetails({
      [`GET ${PROMPT_API}`]: { body: { prompt: prompt({ toolConfiguration, caching: 'TOOLS' }) } },
    });

    // Act
    renderApp(PROMPT_PATH);

    // Assert
    const tools = await screen.findByLabelText('Tools');
    expect(tools).toHaveTextContent('The weather in a city');
    expect(tools).toHaveTextContent('"tool": { "name": "clock" }');
    expect(screen.getByText('Caching').closest('dt')?.nextElementSibling).toHaveTextContent(
      'Tools',
    );
  });

  it('should send only the description when only that was edited', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDetails({ [`PATCH ${PROMPT_API}`]: { body: { prompt: prompt() } } });
    renderApp(PROMPT_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Edit overview' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit prompt' });
    const description = within(dialog).getByRole('textbox', { name: /Description/ });
    await user.clear(description);
    await user.type(description, 'New');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText('Prompt lc-prompt updated.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', PROMPT_API)).toEqual([{ description: 'New' }]);
  });

  it('should say why a version was refused', async () => {
    // Arrange
    const user = userEvent.setup();
    mockDetails({
      [`POST ${VERSIONS_API}`]: {
        status: 400,
        body: errorBody('ValidationException', 'The draft is empty.'),
      },
    });
    renderApp(PROMPT_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Create version' }));

    // Assert
    expect(await screen.findByText('Failed to create version')).toBeInTheDocument();
    expect(screen.getByText('The draft is empty.')).toBeInTheDocument();
  });

  it('should show a version with its own test window', async () => {
    // Arrange
    mockDetails({ [`GET ${VERSIONS_API}/1`]: { body: { prompt: prompt({ version: '1' }) } } });

    // Act
    renderApp(`${PROMPT_PATH}/versions/1`);

    // Assert
    expect(await screen.findByRole('textbox', { name: 'Value of topic' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Version 1' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Run' })).toBeInTheDocument();
  });

  it('should say that a prompt does not exist', async () => {
    // Arrange
    mockApi({
      [`GET ${PROMPT_API}`]: {
        status: 404,
        body: errorBody('ResourceNotFoundException', 'Prompt not found.'),
      },
    });

    // Act
    renderApp(PROMPT_PATH);

    // Assert
    expect(await screen.findByText('Prompt not found')).toBeInTheDocument();
  });
});
