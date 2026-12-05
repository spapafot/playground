import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import { chooseInference } from '../../components/bedrock-component-test-utils';
import {
  API,
  APP_PROFILE_ID,
  createApplicationProfile,
  MODEL_OPTIONS,
  NOVA_PRO_PROFILE,
} from '../inference-test-data';

const PAGE = '/bedrock/inference-profiles/create';

function mockCreateApi() {
  const profile = createApplicationProfile();
  return mockApi({
    [API.modelOptions]: { body: MODEL_OPTIONS },
    [`POST ${API.profiles}`]: { status: 201, body: { inferenceProfile: profile } },
    [API.profile(APP_PROFILE_ID)]: { body: { inferenceProfile: profile } },
    [`${API.profile(APP_PROFILE_ID)}/tags`]: { body: { tags: { team: 'lc' } } },
  });
}

describe('CreateInferenceProfilePage', () => {
  it('should show the errors after a submit without a name or model', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateApi();
    renderApp(PAGE);

    // Act
    await user.click(
      await screen.findByRole('button', { name: 'Create application inference profile' }),
    );

    // Assert
    expect(screen.getByText('Enter a name.')).toBeInTheDocument();
    expect(screen.getByText('Select a model.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', API.profiles)).toHaveLength(0);
  });

  it('should refuse a description with a comma', async () => {
    // Arrange
    const user = userEvent.setup();
    mockCreateApi();
    renderApp(PAGE);
    await user.type(await screen.findByPlaceholderText('Enter description'), 'Fast, cheap');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create application inference profile' }));

    // Assert
    expect(
      screen.getByText(
        'Use letters, numbers, colons and periods, separated by single spaces, hyphens or underscores.',
      ),
    ).toBeInTheDocument();
  });

  it('should copy the chosen system profile and open the new profile', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateApi();
    renderApp(PAGE);
    await user.type(await screen.findByPlaceholderText('Enter name'), 'lc-team-chat');
    await user.type(screen.getByPlaceholderText('Enter description'), 'Team chat');
    await user.click(screen.getByRole('button', { name: 'Select model' }));
    const dialog = await screen.findByRole('dialog', { name: 'Select model' });
    await user.click(await within(dialog).findByRole('option', { name: 'Amazon' }));
    await user.click(within(dialog).getByRole('option', { name: /Nova Pro/ }));
    await chooseInference(user, dialog, /US Nova Pro/);
    await user.click(within(dialog).getByRole('button', { name: 'Apply' }));
    await user.click(screen.getByRole('button', { name: 'Add new tag' }));
    await user.type(screen.getByPlaceholderText('Enter key'), 'team');
    await user.type(screen.getByPlaceholderText('Enter value'), 'lc');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create application inference profile' }));

    // Assert
    expect(await screen.findByText('Inference profile lc-team-chat created.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', API.profiles)).toEqual([
      {
        name: 'lc-team-chat',
        description: 'Team chat',
        copyFrom: NOVA_PRO_PROFILE.arn,
        tags: { team: 'lc' },
      },
    ]);
    expect(await screen.findByRole('heading', { level: 1, name: 'lc-team-chat' })).toBeVisible();
  });
});
