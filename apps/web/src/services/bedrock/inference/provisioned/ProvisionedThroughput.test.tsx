import { screen, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import {
  errorBody,
  expectErrorInDialog,
  getRequestBodies,
  mockApi,
  renderApp,
} from '../../../../test/test-utils';
import {
  API,
  COMMAND_ID,
  COMMAND_MODEL,
  createThroughput,
  MODEL_OPTIONS,
  THROUGHPUT_ARN,
} from '../inference-test-data';

const LIST_API = '/api/bedrock/provisioned-throughputs';
const ITEM_API = `${LIST_API}/${encodeURIComponent(THROUGHPUT_ARN)}`;
const LIST_PATH = '/bedrock/provisioned-throughput';
const DETAILS_PATH = `${LIST_PATH}/${encodeURIComponent(THROUGHPUT_ARN)}`;
const PURCHASE_LABEL = 'Purchase Provisioned Throughput';
const CONFIRM_DIALOG = 'Confirm purchase of Provisioned Throughput';

function mockThroughputApi(routes: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    [API.modelOptions]: {
      body: { ...MODEL_OPTIONS, models: [...MODEL_OPTIONS.models, COMMAND_MODEL] },
    },
    [`GET ${LIST_API}`]: { body: { provisionedThroughputs: [createThroughput()] } },
    [`GET ${ITEM_API}`]: { body: { provisionedThroughput: createThroughput() } },
    [`GET ${ITEM_API}/tags`]: { body: { tags: { team: 'lc' } } },
    ...routes,
  });
}

describe('ProvisionedThroughputPage', () => {
  it('should show the counts and each one with its model and commitment', async () => {
    // Arrange
    mockThroughputApi();

    // Act
    renderApp(LIST_PATH);

    // Assert
    const row = (await screen.findByRole('link', { name: 'lc-throughput' })).closest('tr');
    expect(row).toHaveTextContent('In service');
    expect(row).toHaveTextContent('1 month');
    expect(
      await within(row as HTMLElement).findByRole('link', { name: 'Command' }),
    ).toHaveAttribute('href', `/bedrock/model-catalog/${encodeURIComponent(COMMAND_ID)}`);
    expect(screen.getByText('Active').parentElement).toHaveTextContent('Active1');
    expect(screen.getByText('Inactive').parentElement).toHaveTextContent('Inactive0');
    expect(screen.getByRole('button', { name: 'Actions' })).toBeDisabled();
    expect(document.title).toBe('Provisioned Throughput | Amazon Bedrock | us-east-1');
  });

  it('should show the empty state of the console', async () => {
    // Arrange
    mockThroughputApi({ [`GET ${LIST_API}`]: { body: { provisionedThroughputs: [] } } });

    // Act
    renderApp(LIST_PATH);

    // Assert
    expect(await screen.findByText('No Provisioned Throughput')).toBeInTheDocument();
    expect(screen.getByText('There are currently no resources.')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: PURCHASE_LABEL })).toHaveLength(2);
  });

  it('should delete the selected one after a warning', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockThroughputApi({ [`DELETE ${ITEM_API}`]: { status: 204 } });
    renderApp(LIST_PATH);
    await user.click(await screen.findByRole('radio', { name: 'Select lc-throughput' }));
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete lc-throughput?' });
    expect(dialog).toHaveTextContent('Deletion is permanent.');
    expect(dialog).toHaveTextContent('The emulator allows it at any time.');

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Confirm' }));

    // Assert
    expect(
      await screen.findByText('Provisioned Throughput lc-throughput deleted.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'DELETE', ITEM_API)).toHaveLength(1);
  });

  it('should keep the delete dialog open with the reason of a refusal', async () => {
    // Arrange
    const user = userEvent.setup();
    mockThroughputApi({
      [`DELETE ${ITEM_API}`]: { status: 409, body: errorBody('ConflictException', 'Is in use.') },
    });
    renderApp(DETAILS_PATH);
    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete lc-throughput?' });

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Confirm' }));

    // Assert
    await expectErrorInDialog('Delete lc-throughput?', {
      header: 'Failed to delete Provisioned Throughput lc-throughput',
      message: 'Is in use.',
    });
  });
});

describe('PurchaseProvisionedThroughputPage', () => {
  async function fillForm(user: UserEvent) {
    await user.type(
      await screen.findByRole('textbox', { name: 'Provisioned Throughput name' }),
      'lc-throughput',
    );
    await user.click(screen.getByRole('button', { name: 'Select model' }));
    const selector = await screen.findByRole('dialog', { name: 'Select model' });
    await user.click(await within(selector).findByRole('option', { name: 'Command' }));
    await user.click(within(selector).getByRole('button', { name: 'Apply' }));
    await user.click(screen.getByRole('button', { name: /^Select commitment term/ }));
    await user.click(await screen.findByRole('option', { name: '6 months' }));
    const units = screen.getByRole('spinbutton', { name: 'Model units' });
    await user.clear(units);
    await user.type(units, '3');
  }

  async function review(user: UserEvent): Promise<HTMLElement> {
    await user.click(screen.getByRole('button', { name: PURCHASE_LABEL }));
    return screen.findByRole('dialog', { name: CONFIRM_DIALOG });
  }

  it('should purchase only after the commitment is acknowledged', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockThroughputApi({
      [`POST ${LIST_API}`]: { status: 201, body: { provisionedThroughput: createThroughput() } },
    });
    renderApp(`${LIST_PATH}/purchase`);
    await fillForm(user);
    expect(screen.getByText(`Model ID: ${COMMAND_ID}`)).toBeInTheDocument();
    const dialog = await review(user);
    expect(dialog).toHaveTextContent(`Command (${COMMAND_ID})`);
    const confirm = within(dialog).getByRole('button', { name: 'Confirm purchase' });
    expect(confirm).toBeDisabled();

    // Act
    await user.click(
      within(dialog).getByRole('checkbox', {
        name: 'I acknowledge the commitment term of 6 months and its price.',
      }),
    );
    await user.click(confirm);

    // Assert
    expect(
      await screen.findByText('Provisioned Throughput lc-throughput purchased.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', LIST_API)).toEqual([
      {
        name: 'lc-throughput',
        modelId: COMMAND_ID,
        commitmentTerm: 'SixMonths',
        modelUnits: 3,
        tags: {},
      },
    ]);
    expect(await screen.findByRole('heading', { name: 'Overview' })).toBeInTheDocument();
  });

  it('should show a refused purchase above the buttons of the form', async () => {
    // Arrange
    const user = userEvent.setup();
    mockThroughputApi({
      [`POST ${LIST_API}`]: {
        status: 400,
        body: errorBody('ServiceQuotaExceededException', 'Your account has no model units left.'),
      },
    });
    renderApp(`${LIST_PATH}/purchase`);
    await fillForm(user);
    const dialog = await review(user);

    // Act
    await user.click(within(dialog).getByRole('checkbox'));
    await user.click(within(dialog).getByRole('button', { name: 'Confirm purchase' }));

    // Assert
    expect(
      (await screen.findAllByText('Your account has no model units left.'))[0],
    ).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: CONFIRM_DIALOG })).not.toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Provisioned Throughput name' })).toHaveValue(
      'lc-throughput',
    );
  });

  it('should name what is missing and open no dialog', async () => {
    // Arrange
    const user = userEvent.setup();
    mockThroughputApi();
    renderApp(`${LIST_PATH}/purchase`);
    await user.clear(await screen.findByRole('spinbutton', { name: 'Model units' }));

    // Act
    await user.click(screen.getByRole('button', { name: PURCHASE_LABEL }));

    // Assert
    for (const message of [
      'Enter a name.',
      'Select a model.',
      'Select a commitment term.',
      'Enter a whole number of 1 or more.',
    ]) {
      expect((await screen.findAllByText(message))[0]).toBeInTheDocument();
    }
    expect(screen.queryByRole('dialog', { name: CONFIRM_DIALOG })).not.toBeInTheDocument();
  });
});

describe('ProvisionedThroughputDetailPage', () => {
  it('should show the overview, the tags and that a model call is refused', async () => {
    // Arrange
    mockThroughputApi();

    // Act
    renderApp(DETAILS_PATH);

    // Assert
    expect(
      await screen.findByRole('heading', { level: 1, name: 'lc-throughput' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Provisioned Throughput overview' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/a model call with its ARN is refused/)).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'Command' })).toBeInTheDocument();
    expect(screen.getByText(COMMAND_ID)).toBeInTheDocument();
    expect(await screen.findByText('team')).toBeInTheDocument();
    const breadcrumbs = screen.getByRole('navigation', { name: 'Breadcrumbs' });
    expect(within(breadcrumbs).getAllByText('lc-throughput')[0]).toBeInTheDocument();
  });

  it('should show why it failed', async () => {
    // Arrange
    const failed = createThroughput({ status: 'Failed', failureMessage: 'No capacity.' });
    mockThroughputApi({ [`GET ${ITEM_API}`]: { body: { provisionedThroughput: failed } } });

    // Act
    renderApp(DETAILS_PATH);

    // Assert
    expect(await screen.findByText('No capacity.')).toBeInTheDocument();
  });

  it('should show the not found state for one that is gone', async () => {
    // Arrange
    mockThroughputApi({
      [`GET ${ITEM_API}`]: {
        status: 404,
        body: errorBody('ResourceNotFoundException', 'Not found.'),
      },
    });

    // Act
    renderApp(DETAILS_PATH);

    // Assert
    expect(await screen.findByText('Provisioned Throughput not found')).toBeInTheDocument();
  });
});
