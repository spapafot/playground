import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, mockApi, renderApp } from '../../../test/test-utils';
import { createApiSummary } from '../apigateway-test-data';

const APIS_PATH = '/apigateway/apis';
const APIS_API_PATH = '/api/apigateway/apis';

const httpApi = createApiSummary('orders-api', 'HTTP', { id: 'httpid0001' });
const restApi = createApiSummary('pets-api', 'REST', {
  id: 'restid0001',
  endpointType: 'EDGE',
  description: 'Pet store',
});
const webSocketApi = createApiSummary('chat-api', 'WEBSOCKET', { id: 'wsid000001' });

function getRowOf(text: string): HTMLElement {
  const row = screen.getByText(text).closest('tr');
  if (!row) throw new Error(`No table row for ${text}`);
  return row;
}

describe('ApiListPage', () => {
  describe('when the emulator has APIs', () => {
    it('should list HTTP and REST APIs with the captured columns', async () => {
      // Arrange
      mockApi({ [APIS_API_PATH]: { body: { apis: [httpApi, restApi, webSocketApi] } } });

      // Act
      renderApp(APIS_PATH);

      // Assert
      expect(await screen.findByRole('link', { name: 'orders-api' })).toHaveAttribute(
        'href',
        '/apigateway/apis/http/httpid0001',
      );
      expect(screen.getByRole('link', { name: 'pets-api' })).toHaveAttribute(
        'href',
        '/apigateway/apis/rest/restid0001/resources',
      );
      const restRow = within(getRowOf('restid0001'));
      expect(restRow.getByText('REST')).toBeInTheDocument();
      expect(restRow.getByText('Edge-optimized')).toBeInTheDocument();
      expect(restRow.getByText('Pet store')).toBeInTheDocument();
      expect(restRow.getByText('TLS_1_0')).toBeInTheDocument();
      expect(restRow.getByText('Available')).toBeInTheDocument();
      expect(within(getRowOf('httpid0001')).getByText('Regional')).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: /^APIs/ })).toHaveTextContent('(0/3)');
    });

    it('should link a WebSocket API to its routes', async () => {
      // Arrange
      mockApi({ [APIS_API_PATH]: { body: { apis: [webSocketApi] } } });

      // Act
      renderApp(APIS_PATH);

      // Assert
      expect(await screen.findByRole('link', { name: 'chat-api' })).toHaveAttribute(
        'href',
        `/apigateway/apis/websocket/${webSocketApi.id}/routes`,
      );
      expect(within(getRowOf('chat-api')).getByText('WebSocket')).toBeInTheDocument();
    });

    it('should delete every selected API through its own endpoint after a typed confirmation', async () => {
      // Arrange
      const user = userEvent.setup();
      let remainingApis = [httpApi, restApi];
      const fetchMock = mockApi({
        [APIS_API_PATH]: () => ({ body: { apis: remainingApis } }),
        'DELETE /api/apigateway/http-apis/httpid0001': () => {
          remainingApis = remainingApis.filter((api) => api.id !== httpApi.id);
          return { status: 204 };
        },
        'DELETE /api/apigateway/rest-apis/restid0001': async () => {
          remainingApis = remainingApis.filter((api) => api.id !== restApi.id);
          await waitFor(() =>
            expect(screen.queryByRole('checkbox', { name: 'Select pets-api' })).toBeNull(),
          );
          return { status: 204 };
        },
      });
      renderApp(APIS_PATH);
      await screen.findByRole('link', { name: 'orders-api' });
      expect(screen.getByRole('button', { name: 'Delete' })).toBeDisabled();

      // Act
      await user.click(screen.getByRole('checkbox', { name: 'Select orders-api' }));
      await user.click(screen.getByRole('checkbox', { name: 'Select pets-api' }));
      expect(screen.getByRole('heading', { name: /^APIs/ })).toHaveTextContent('(2/2)');
      await user.click(screen.getByRole('button', { name: 'Delete' }));
      const dialog = within(await screen.findByRole('dialog'));
      await user.type(dialog.getByRole('textbox'), 'confirm');
      await user.click(dialog.getByRole('button', { name: 'Delete' }));
      // The list is read again before the delete has answered, as polling can do
      await user.click(screen.getByRole('button', { name: 'Refresh APIs' }));

      // Assert
      expect(await screen.findByText('Successfully deleted 2 APIs.')).toBeInTheDocument();
      const deleteCalls = fetchMock.mock.calls.filter(
        ([, init]) => (init as RequestInit | undefined)?.method === 'DELETE',
      );
      expect(deleteCalls.map(([input]) => String(input))).toEqual([
        '/api/apigateway/http-apis/httpid0001',
        '/api/apigateway/rest-apis/restid0001',
      ]);
      await waitFor(() => expect(screen.getByText('No API')).toBeInTheDocument());
    });
  });

  describe('when there are no APIs', () => {
    it('should show the captured empty state with a create button', async () => {
      // Arrange
      mockApi({ [APIS_API_PATH]: { body: { apis: [] } } });

      // Act
      renderApp(APIS_PATH);

      // Assert
      expect(await screen.findByText('No API')).toBeInTheDocument();
      expect(screen.getByText('You don’t have any APIs.')).toBeInTheDocument();
      expect(screen.getAllByRole('button', { name: 'Create API' })).toHaveLength(2);
      expect(screen.getByRole('heading', { name: /^APIs/ })).toHaveTextContent('(0/0)');
    });
  });

  describe('when the APIs cannot be loaded', () => {
    it('should show the error and load again on Retry', async () => {
      // Arrange
      const user = userEvent.setup();
      let callCount = 0;
      mockApi({
        [APIS_API_PATH]: () => {
          callCount += 1;
          return callCount === 1
            ? { status: 503, body: errorBody('EMULATOR_UNREACHABLE', 'Emulator is down') }
            : { body: { apis: [httpApi] } };
        },
      });
      renderApp(APIS_PATH);
      expect(await screen.findByText('Failed to load APIs')).toBeInTheDocument();

      // Act
      await user.click(screen.getByRole('button', { name: 'Retry' }));

      // Assert
      expect(await screen.findByRole('link', { name: 'orders-api' })).toBeInTheDocument();
    });
  });
});
