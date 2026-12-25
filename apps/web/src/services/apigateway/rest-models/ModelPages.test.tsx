import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { createRestApiDetail } from '../apigateway-test-data';
import type { RestModel } from './rest-models-types';

const restApi = createRestApiDetail();
const API_PATH = `/api/apigateway/rest-apis/${restApi.id}`;
const MODELS_API_PATH = `${API_PATH}/models`;
const PAGE = `/apigateway/apis/rest/${restApi.id}/models`;
const PET_SCHEMA = '{"type":"object","properties":{"name":{"type":"string"}}}';

const petModel: RestModel = {
  id: 'mod001',
  name: 'Pet',
  description: 'One pet',
  contentType: 'application/json',
  schema: PET_SCHEMA,
};

function mockModelApi(overrides: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    [API_PATH]: { body: { restApi } },
    [MODELS_API_PATH]: { body: { models: [petModel] } },
    [`POST ${MODELS_API_PATH}`]: { status: 201, body: { model: petModel } },
    [`PUT ${MODELS_API_PATH}/Pet`]: { body: { model: petModel } },
    [`DELETE ${MODELS_API_PATH}/Pet`]: {
      status: 409,
      body: errorBody('ConflictException', 'Cannot delete model Pet, is referenced in a method.'),
    },
    ...overrides,
  });
}

describe('Models page', () => {
  it('should list the models and show the schema of the chosen one', async () => {
    // Arrange
    const user = userEvent.setup();
    mockModelApi();
    renderApp(PAGE);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Pet' }));

    // Assert
    expect(screen.getByText('One pet')).toBeInTheDocument();
    expect(screen.getByLabelText('Model schema Pet')).toHaveTextContent('"name"');
  });

  it('should report a model that methods still use', async () => {
    // Arrange
    const user = userEvent.setup();
    mockModelApi();
    renderApp(PAGE);
    await user.click(await screen.findByRole('radio', { name: /Pet/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.type(dialog.getByRole('textbox'), 'delete');
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(
      await screen.findByText(/Cannot delete model Pet, is referenced in a method./),
    ).toBeInTheDocument();
  });
});

describe('Model form page', () => {
  it('should create a model with its schema', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockModelApi();
    renderApp(`${PAGE}/create`);
    await screen.findByRole('heading', { name: 'Create model' });

    // Act
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Order');
    fireEvent.change(screen.getByLabelText('Model schema'), {
      target: { value: '{"type":"object"}' },
    });
    await user.click(screen.getByRole('button', { name: 'Create model' }));

    // Assert
    expect(await screen.findByText('Successfully created model Order.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', MODELS_API_PATH)).toEqual([
      {
        name: 'Order',
        description: '',
        contentType: 'application/json',
        schema: '{"type":"object"}',
      },
    ]);
  });

  it('should refuse a taken name, a name with a dash and a schema that is not an object', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockModelApi();
    renderApp(`${PAGE}/create`);
    await screen.findByRole('heading', { name: 'Create model' });

    // Act
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Pet');
    fireEvent.change(screen.getByLabelText('Model schema'), { target: { value: '[]' } });
    await user.click(screen.getByRole('button', { name: 'Create model' }));

    // Assert
    expect(
      await screen.findByText('A model named Pet already exists in this API.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Enter the model schema as a JSON object.')).toBeInTheDocument();
    await user.clear(screen.getByRole('textbox', { name: 'Name' }));
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'my-model');
    expect(
      await screen.findByText('Model names can contain only letters and numbers.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', MODELS_API_PATH)).toHaveLength(0);
  });

  it('should save only the description when the schema did not change', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockModelApi();
    renderApp(`${PAGE}/Pet/edit`);
    await screen.findByRole('heading', { name: 'Edit model Pet' });

    // Act
    await user.clear(screen.getByRole('textbox', { name: /^Description/ }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Successfully updated model Pet.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', `${MODELS_API_PATH}/Pet`)).toEqual([
      { description: '' },
    ]);
  });

  it('should open with the stored model and keep its schema when the description changes', async () => {
    // Arrange
    const user = userEvent.setup();
    let stored = petModel;
    const fetchMock = mockModelApi({
      [MODELS_API_PATH]: () => ({ body: { models: [stored] } }),
    });
    renderApp(PAGE);
    await user.click(await screen.findByRole('radio', { name: /Pet/ }));
    stored = { ...petModel, description: 'A pet', schema: '{"type":"object","required":["id"]}' };

    // Act
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    const description = await screen.findByRole('textbox', { name: /^Description/ });
    expect(description).toHaveValue('A pet');
    expect(
      screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Model schema' }).value,
    ).toMatch(/required/);
    await user.type(description, ' of the shop');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Successfully updated model Pet.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', `${MODELS_API_PATH}/Pet`)).toEqual([
      { description: 'A pet of the shop' },
    ]);
  });

  it('should send nothing when nothing changed', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockModelApi();
    renderApp(`${PAGE}/Pet/edit`);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByRole('radio', { name: /Pet/ })).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${MODELS_API_PATH}/Pet`)).toEqual([]);
  });
});
