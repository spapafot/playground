import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { createFunctionSummary, functionApiUrl } from '../lambda-test-data';

const LIST_PATH = '/lambda/functions';
const LIST_API = '/api/lambda/functions';

const nodeFunction = createFunctionSummary('orders-api', { description: 'Orders' });
const pythonFunction = createFunctionSummary('reports', { runtime: 'python3.13' });

function rowOf(functionName: string): HTMLElement {
  const row = screen.getByRole('link', { name: functionName }).closest('tr');
  if (!row) throw new Error(`No row for ${functionName}`);
  return row;
}

describe('FunctionListPage', () => {
  it('should show a row per function with the console columns', async () => {
    // Arrange
    mockApi({ [LIST_API]: { body: { functions: [nodeFunction, pythonFunction] } } });

    // Act
    renderApp(LIST_PATH);

    // Assert
    expect(await screen.findByRole('link', { name: 'orders-api' })).toHaveAttribute(
      'href',
      '/lambda/functions/orders-api',
    );
    const ordersRow = within(rowOf('orders-api'));
    expect(ordersRow.getByText('Orders')).toBeInTheDocument();
    expect(ordersRow.getByText('Node.js 22.x')).toBeInTheDocument();
    expect(ordersRow.getByText('Zip')).toBeInTheDocument();
    expect(ordersRow.getByText('Standard')).toBeInTheDocument();
    expect(within(rowOf('reports')).getByText('Python 3.13')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: /Event Functions/ })).toHaveTextContent(
      '(2)',
    );
  });

  it('should show the empty state when there are no functions', async () => {
    // Arrange
    mockApi({ [LIST_API]: { body: { functions: [] } } });

    // Act
    renderApp(LIST_PATH);

    // Assert
    expect(await screen.findByText('No functions')).toBeInTheDocument();
    expect(screen.getByText('You do not have any functions.')).toBeInTheDocument();
  });

  it('should show the error with a Retry button when the list cannot be loaded', async () => {
    // Arrange
    mockApi({ [LIST_API]: { status: 503, body: errorBody('EMULATOR_UNREACHABLE', 'Down') } });

    // Act
    renderApp(LIST_PATH);

    // Assert
    expect(await screen.findByText('Failed to load functions')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });

  it('should narrow the rows with the search filter', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({ [LIST_API]: { body: { functions: [nodeFunction, pythonFunction] } } });
    renderApp(LIST_PATH);
    await screen.findByRole('link', { name: 'orders-api' });

    // Act
    await user.type(screen.getByRole('searchbox', { name: 'Search functions' }), 'python');

    // Assert
    expect(screen.queryByRole('link', { name: 'orders-api' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'reports' })).toBeInTheDocument();
  });

  it('should delete the selected functions after typing confirm', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [LIST_API]: { body: { functions: [nodeFunction, pythonFunction] } },
      [`DELETE ${functionApiUrl('orders-api')}`]: { status: 204 },
      [`DELETE ${functionApiUrl('reports')}`]: { status: 204 },
    });
    renderApp(LIST_PATH);
    await screen.findByRole('link', { name: 'orders-api' });
    expect(screen.getByRole('button', { name: 'Actions' })).toBeDisabled();
    await user.click(screen.getByRole('checkbox', { name: 'orders-api' }));
    await user.click(screen.getByRole('checkbox', { name: 'reports' }));
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Delete' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('button', { name: 'Delete' })).toBeDisabled();

    // Act
    await user.type(within(dialog).getByPlaceholderText('confirm'), 'confirm');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('2 functions deleted successfully.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'DELETE', functionApiUrl('orders-api'))).toHaveLength(1);
    expect(getRequestBodies(fetchMock, 'DELETE', functionApiUrl('reports'))).toHaveLength(1);
  });
});
