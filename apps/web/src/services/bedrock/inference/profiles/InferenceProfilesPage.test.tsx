import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import {
  API,
  APP_PROFILE_ID,
  createApplicationProfile,
  createProfile,
  MODEL_OPTIONS,
} from '../inference-test-data';

const PAGE = '/bedrock/inference-profiles';

function rowOf(name: string): HTMLElement {
  const row = screen.getByRole('link', { name }).closest('tr');
  if (!row) throw new Error(`No table row for ${name}`);
  return row;
}

describe('InferenceProfilesPage', () => {
  describe('on the System-defined tab', () => {
    it('should list each profile with its model, ID and Regions', async () => {
      // Arrange
      mockApi({
        [API.modelOptions]: { body: MODEL_OPTIONS },
        [API.systemProfiles]: { body: { inferenceProfiles: [createProfile()] } },
      });

      // Act
      renderApp(PAGE);

      // Assert
      const link = await screen.findByRole('link', { name: 'US Anthropic Claude 3 Haiku' });
      expect(link).toHaveAttribute(
        'href',
        `${PAGE}/${encodeURIComponent('us.anthropic.claude-3-haiku-20240307-v1:0')}`,
      );
      const row = within(rowOf('US Anthropic Claude 3 Haiku'));
      // The catalog lacks Claude 3 Haiku, so the name comes from the profile
      expect(await row.findByText('Anthropic Claude 3 Haiku')).toBeInTheDocument();
      expect(row.getByText('US East (N. Virginia) us-east-1,')).toBeInTheDocument();
      expect(row.getByText('US West (Oregon) us-west-2')).toBeInTheDocument();
      expect(
        screen.getByRole('heading', { name: /System-defined inference profiles/ }),
      ).toHaveTextContent('(1)');
      expect(screen.queryByRole('button', { name: 'Create inference profile' })).toBeNull();
      expect(document.title).toBe('Cross-region inference | Amazon Bedrock | us-east-1');
    });
  });

  describe('on the Application tab', () => {
    it('should show the empty state with Create inference profile', async () => {
      // Arrange
      mockApi({
        [API.modelOptions]: { body: MODEL_OPTIONS },
        [API.applicationProfiles]: { body: { inferenceProfiles: [] } },
      });

      // Act
      renderApp(`${PAGE}?tab=application`);

      // Assert
      expect(await screen.findByText('No base models')).toBeInTheDocument();
      expect(screen.getByText('Use during invocation')).toBeInTheDocument();
      expect(screen.getAllByRole('button', { name: 'Create inference profile' })).toHaveLength(2);
      expect(screen.getByRole('button', { name: 'Delete' })).toBeDisabled();
    });

    it('should delete the selected profiles after the typed confirmation', async () => {
      // Arrange
      const user = userEvent.setup();
      let isDeleted = false;
      const fetchMock = mockApi({
        [API.modelOptions]: { body: MODEL_OPTIONS },
        [API.applicationProfiles]: () => ({
          body: { inferenceProfiles: isDeleted ? [] : [createApplicationProfile()] },
        }),
        [`DELETE ${API.profile(APP_PROFILE_ID)}`]: () => {
          isDeleted = true;
          return { status: 204 };
        },
      });
      renderApp(`${PAGE}?tab=application`);
      await user.click(await screen.findByRole('checkbox', { name: 'Select lc-team-chat' }));

      // Act
      await user.click(screen.getByRole('button', { name: 'Delete' }));
      const dialog = await screen.findByRole('dialog', { name: 'Delete lc-team-chat?' });
      await user.type(within(dialog).getByRole('textbox'), 'delete');
      await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

      // Assert
      expect(await screen.findByText('Inference profile lc-team-chat deleted.')).toBeVisible();
      expect(getRequestBodies(fetchMock, 'DELETE', API.profile(APP_PROFILE_ID))).toHaveLength(1);
    });

    it('should switch tabs through the URL', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({
        [API.modelOptions]: { body: MODEL_OPTIONS },
        [API.systemProfiles]: { body: { inferenceProfiles: [] } },
        [API.applicationProfiles]: { body: { inferenceProfiles: [createApplicationProfile()] } },
      });
      renderApp(PAGE);

      // Act
      await user.click(await screen.findByRole('tab', { name: 'Application' }));

      // Assert
      const row = within(await screen.findByRole('row', { name: /lc-team-chat/ }));
      expect(row.getByText('Nova Pro')).toBeInTheDocument();
      expect(row.getByText('Active')).toBeInTheDocument();
    });
  });
});
