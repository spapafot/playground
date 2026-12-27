import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import {
  API,
  APP_PROFILE_ID,
  createApplicationProfile,
  createProfile,
  MODEL_OPTIONS,
} from '../inference-test-data';

const SYSTEM_ID = 'us.anthropic.claude-3-haiku-20240307-v1:0';

describe('InferenceProfileDetailPage', () => {
  it('should show a system profile without tags or Delete', async () => {
    // Arrange
    mockApi({
      [API.modelOptions]: { body: MODEL_OPTIONS },
      [API.profile(SYSTEM_ID)]: { body: { inferenceProfile: createProfile() } },
    });

    // Act
    renderApp(`/bedrock/inference-profiles/${encodeURIComponent(SYSTEM_ID)}`);

    // Assert
    expect(
      await screen.findByRole('heading', { level: 1, name: 'US Anthropic Claude 3 Haiku' }),
    ).toBeVisible();
    expect(screen.getByText('System-defined')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Models/ })).toHaveTextContent('(2)');
    expect(screen.getByText('US West (Oregon) us-west-2')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Manage tags' })).toBeNull();
  });

  it('should save the tags of an application profile', async () => {
    // Arrange
    const user = userEvent.setup();
    const tagsPath = `${API.profile(APP_PROFILE_ID)}/tags`;
    const fetchMock = mockApi({
      [API.modelOptions]: { body: MODEL_OPTIONS },
      [API.profile(APP_PROFILE_ID)]: { body: { inferenceProfile: createApplicationProfile() } },
      [tagsPath]: { body: { tags: { team: 'lc' } } },
      [`PUT ${tagsPath}`]: { status: 204 },
    });
    renderApp(`/bedrock/inference-profiles/${APP_PROFILE_ID}`);
    await user.click(await screen.findByRole('button', { name: 'Manage tags' }));
    const dialog = await screen.findByRole('dialog', { name: 'Manage tags' });

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Add new tag' }));
    const keys = within(dialog).getAllByPlaceholderText('Enter key');
    await user.type(keys[1] as HTMLElement, 'env');
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Tags of the inference profile updated.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', tagsPath)).toEqual([
      { tags: { team: 'lc', env: '' }, loaded: { team: 'lc' } },
    ]);
  });

  it('should delete an application profile and return to the Application tab', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [API.modelOptions]: { body: MODEL_OPTIONS },
      [API.profile(APP_PROFILE_ID)]: { body: { inferenceProfile: createApplicationProfile() } },
      [`${API.profile(APP_PROFILE_ID)}/tags`]: { body: { tags: {} } },
      [`DELETE ${API.profile(APP_PROFILE_ID)}`]: { status: 204 },
      [API.applicationProfiles]: { body: { inferenceProfiles: [] } },
    });
    renderApp(`/bedrock/inference-profiles/${APP_PROFILE_ID}`);
    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete lc-team-chat?' });

    // Act
    await user.type(within(dialog).getByRole('textbox'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('No base models')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'DELETE', API.profile(APP_PROFILE_ID))).toHaveLength(1);
  });

  it('should say when the profile does not exist', async () => {
    // Arrange
    mockApi({
      [API.profile('missing')]: {
        status: 404,
        body: errorBody('ResourceNotFoundException', 'Inference profile not found.'),
      },
    });

    // Act
    renderApp('/bedrock/inference-profiles/missing');

    // Assert
    expect(await screen.findByText('Inference profile not found')).toBeVisible();
  });
});
