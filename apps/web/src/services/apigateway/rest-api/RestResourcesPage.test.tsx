import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import {
  errorBody,
  getRequestBodies,
  mockApi,
  renderApp,
  type MockApiResponse,
} from '../../../test/test-utils';
import { createRestApiDetail, createRestResources } from '../apigateway-test-data';

const restApi = createRestApiDetail();
const RESOURCES_PATH = `/apigateway/apis/rest/${restApi.id}/resources`;
const API_PATH = `/api/apigateway/rest-apis/${restApi.id}`;
const RESOURCES_API_PATH = `${API_PATH}/resources`;

function mockResourcesApi(resourcesResponse?: MockApiResponse) {
  return mockApi({
    [API_PATH]: { body: { restApi } },
    [RESOURCES_API_PATH]: resourcesResponse ?? { body: { resources: createRestResources() } },
    [`DELETE ${RESOURCES_API_PATH}/pets01`]: { status: 204 },
    [`DELETE ${RESOURCES_API_PATH}/pets01/methods/GET`]: { status: 204 },
    [`DELETE ${API_PATH}`]: { status: 204 },
    '/api/apigateway/apis': { body: { apis: [] } },
  });
}

describe('RestResourcesPage', () => {
  describe('when the API has resources', () => {
    it('should show the tree with every resource and method and select the root', async () => {
      // Arrange
      mockResourcesApi();

      // Act
      renderApp(RESOURCES_PATH);

      // Assert
      expect(await screen.findByRole('heading', { level: 1, name: 'pets-api' })).toBeVisible();
      const tree = within(await screen.findByRole('navigation', { name: 'Resource tree' }));
      expect(tree.getByRole('link', { name: 'Resource /' })).toBeInTheDocument();
      expect(tree.getByRole('link', { name: 'Resource /pets' })).toHaveTextContent('/pets');
      expect(tree.getByRole('link', { name: 'Resource /pets/{petId}' })).toHaveTextContent(
        '/{petId}',
      );
      expect(tree.getByRole('link', { name: 'GET /pets' })).toHaveAttribute(
        'href',
        `${RESOURCES_PATH}/pets01/methods/GET`,
      );
      const [deleteResourceButton] = screen.getAllByRole('button', { name: 'Delete' });
      expect(deleteResourceButton).toBeDisabled();
      expect(screen.getByText('No methods')).toBeInTheDocument();
      const sideNavigation = within(screen.getByRole('navigation', { name: 'Service navigation' }));
      expect(sideNavigation.getByRole('link', { name: 'Resources' })).toHaveAttribute(
        'aria-current',
        'page',
      );
    });

    it('should show the methods of the resource chosen in the tree', async () => {
      // Arrange
      const user = userEvent.setup();
      mockResourcesApi();
      renderApp(RESOURCES_PATH);
      const tree = within(await screen.findByRole('navigation', { name: 'Resource tree' }));

      // Act
      await user.click(tree.getByRole('link', { name: 'Resource /pets' }));

      // Assert
      const methods = within(await screen.findByRole('table', { name: 'Methods' }));
      expect(methods.getByRole('link', { name: 'GET' })).toBeInTheDocument();
      expect(methods.getByText('Lambda')).toBeInTheDocument();
      expect(methods.getByText('None')).toBeInTheDocument();
      expect(methods.getByText('Not required')).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: /Methods/ })).toHaveTextContent('(1)');
      expect(screen.getAllByRole('button', { name: 'Delete' })[0]).toBeEnabled();
    });
  });

  describe('delete actions', () => {
    it('should delete the selected resource after confirmation', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockResourcesApi();
      renderApp(`${RESOURCES_PATH}/pets01`);
      await screen.findByRole('table', { name: 'Methods' });

      // Act
      await user.click(screen.getAllByRole('button', { name: 'Delete' })[0] as HTMLElement);
      const dialog = within(await screen.findByRole('dialog'));
      await user.click(dialog.getByRole('button', { name: 'Delete' }));

      // Assert
      expect(await screen.findByText('Resource /pets deleted successfully.')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'DELETE', `${RESOURCES_API_PATH}/pets01`)).toHaveLength(1);
    });

    it('should confirm a deleted resource after the refreshed tree no longer has it', async () => {
      // Arrange
      const user = userEvent.setup();
      let resources = createRestResources();
      mockApi({
        [API_PATH]: { body: { restApi } },
        [RESOURCES_API_PATH]: () => ({ body: { resources } }),
        [`DELETE ${RESOURCES_API_PATH}/pets01`]: () => {
          resources = resources.filter((resource) => !resource.path.startsWith('/pets'));
          return { status: 204 };
        },
      });
      renderApp(`${RESOURCES_PATH}/pets01`);
      await screen.findByRole('table', { name: 'Methods' });

      // Act
      await user.click(screen.getAllByRole('button', { name: 'Delete' })[0] as HTMLElement);
      const dialog = within(await screen.findByRole('dialog'));
      await user.click(dialog.getByRole('button', { name: 'Delete' }));

      // Assert
      expect(await screen.findByText('Resource /pets deleted successfully.')).toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('should confirm a deleted method after the refreshed tree no longer has it', async () => {
      // Arrange
      const user = userEvent.setup();
      let resources = createRestResources();
      mockApi({
        [API_PATH]: { body: { restApi } },
        [RESOURCES_API_PATH]: () => ({ body: { resources } }),
        [`DELETE ${RESOURCES_API_PATH}/pets01/methods/GET`]: () => {
          resources = resources.map((resource) =>
            resource.id === 'pets01'
              ? {
                  ...resource,
                  methods: resource.methods.filter((method) => method.httpMethod !== 'GET'),
                }
              : resource,
          );
          return { status: 204 };
        },
      });
      renderApp(`${RESOURCES_PATH}/pets01`);
      await user.click(await screen.findByRole('radio', { name: 'Select GET' }));

      // Act
      const deleteButtons = screen.getAllByRole('button', { name: 'Delete' });
      await user.click(deleteButtons[deleteButtons.length - 1] as HTMLElement);
      const dialog = within(await screen.findByRole('dialog'));
      await user.click(dialog.getByRole('button', { name: 'Delete' }));

      // Assert
      expect(
        await screen.findByText('Method GET on /pets deleted successfully.'),
      ).toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('should delete the selected method of a resource', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockResourcesApi();
      renderApp(`${RESOURCES_PATH}/pets01`);
      await user.click(await screen.findByRole('radio', { name: 'Select GET' }));

      // Act
      const deleteButtons = screen.getAllByRole('button', { name: 'Delete' });
      await user.click(deleteButtons[deleteButtons.length - 1] as HTMLElement);
      const dialog = within(await screen.findByRole('dialog'));
      await user.click(dialog.getByRole('button', { name: 'Delete' }));

      // Assert
      expect(
        await screen.findByText('Method GET on /pets deleted successfully.'),
      ).toBeInTheDocument();
      expect(
        getRequestBodies(fetchMock, 'DELETE', `${RESOURCES_API_PATH}/pets01/methods/GET`),
      ).toHaveLength(1);
    });

    it('should delete the API only after "confirm" is typed and return to the APIs', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockResourcesApi();
      renderApp(RESOURCES_PATH);
      await screen.findByRole('heading', { level: 1, name: 'pets-api' });
      await user.click(screen.getByRole('button', { name: 'Delete API' }));
      const dialog = within(await screen.findByRole('dialog'));
      expect(dialog.getByRole('button', { name: 'Delete' })).toBeDisabled();

      // Act
      await user.type(dialog.getByPlaceholderText('confirm'), 'confirm');
      await user.click(dialog.getByRole('button', { name: 'Delete' }));

      // Assert
      expect(await screen.findByText('Successfully deleted API pets-api.')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'DELETE', API_PATH)).toHaveLength(1);
    });
  });

  describe('when something cannot be loaded', () => {
    it('should show the error and load the resources again on Retry', async () => {
      // Arrange
      const user = userEvent.setup();
      let callCount = 0;
      mockApi({
        [API_PATH]: { body: { restApi } },
        [RESOURCES_API_PATH]: () => {
          callCount += 1;
          return callCount === 1
            ? { status: 500, body: errorBody('InternalError', 'Resource listing failed.') }
            : { body: { resources: createRestResources() } };
        },
      });
      renderApp(RESOURCES_PATH);
      expect(await screen.findByText('Resource listing failed.')).toBeInTheDocument();

      // Act
      await user.click(screen.getByRole('button', { name: 'Retry' }));

      // Assert
      expect(await screen.findByRole('navigation', { name: 'Resource tree' })).toBeInTheDocument();
    });

    it('should say so when the API does not exist', async () => {
      // Arrange
      mockApi({
        [API_PATH]: { status: 404, body: errorBody('NotFoundException', 'Invalid API identifier') },
        [RESOURCES_API_PATH]: {
          status: 404,
          body: errorBody('NotFoundException', 'Invalid API identifier'),
        },
      });

      // Act
      renderApp(RESOURCES_PATH);

      // Assert
      expect(await screen.findByText('API not found')).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Back to APIs' })).toHaveAttribute(
        'href',
        '/apigateway/apis',
      );
    });

    it('should say so when the resource is not in the API', async () => {
      // Arrange
      mockResourcesApi();

      // Act
      renderApp(`${RESOURCES_PATH}/missing1`);

      // Assert
      expect(await screen.findByText('Resource not found')).toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: 'Resource details' })).not.toBeInTheDocument();
    });
  });
});
