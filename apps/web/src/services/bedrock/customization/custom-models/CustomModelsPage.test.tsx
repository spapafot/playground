import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import {
  API,
  createCustomModel,
  createJob,
  JOB_ARN,
  MODEL_ARN,
  MODEL_OPTIONS,
} from '../customization-test-data';

const PAGE = '/bedrock/custom-models';

describe('CustomModelsPage', () => {
  describe('Models tab', () => {
    it('should show the empty state with Fine-tune model and no Setup inference', async () => {
      // Arrange
      mockApi({
        [API.modelOptions]: { body: MODEL_OPTIONS },
        [API.models]: { body: { customModels: [] } },
      });

      // Act
      renderApp(PAGE);

      // Assert
      expect(await screen.findByText('No custom models')).toBeVisible();
      expect(screen.getAllByRole('button', { name: 'Fine-tune model' })).toHaveLength(2);
      expect(screen.queryByRole('button', { name: 'Setup inference' })).toBeNull();
      expect(screen.getByRole('heading', { level: 2, name: 'How it works' })).toBeVisible();
      expect(screen.getByText(/no longer be able to access Continued pre-training/)).toBeVisible();
      expect(document.title).toBe('Custom models | Amazon Bedrock | us-east-1');
    });

    it('should list each custom model with its status, base model, type and provider', async () => {
      // Arrange
      mockApi({
        [API.modelOptions]: { body: MODEL_OPTIONS },
        [API.models]: { body: { customModels: [createCustomModel()] } },
      });

      // Act
      renderApp(PAGE);

      // Assert
      const link = await screen.findByRole('link', { name: 'lc-model' });
      expect(link).toHaveAttribute('href', `${PAGE}/models/${encodeURIComponent(MODEL_ARN)}`);
      const row = within(screen.getByRole('row', { name: /lc-model/ }));
      expect(row.getByText('Active')).toBeInTheDocument();
      expect(await row.findByText('Nova Micro')).toBeInTheDocument();
      expect(row.getByText('Fine-tuning')).toBeInTheDocument();
      expect(row.getByText('Amazon')).toBeInTheDocument();
      expect(
        screen.getByRole('columnheader', { name: /Creation time \(UTC[+-]\d\d:\d\d\)/ }),
      ).toBeVisible();
    });

    it('should delete the selected model after the typed confirmation', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        [API.modelOptions]: { body: MODEL_OPTIONS },
        [API.models]: { body: { customModels: [createCustomModel()] } },
        [`DELETE ${API.model(MODEL_ARN)}`]: { status: 204 },
      });
      renderApp(PAGE);
      await user.click(await screen.findByRole('radio', { name: 'Select lc-model' }));
      await user.click(screen.getByRole('button', { name: 'Actions' }));
      await user.click(screen.getByRole('menuitem', { name: 'Delete' }));
      const dialog = await screen.findByRole('dialog', { name: 'Delete custom model?' });
      await user.type(within(dialog).getByRole('textbox'), 'delete');

      // Act
      await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

      // Assert
      expect(await screen.findByText('Custom model lc-model deleted.')).toBeVisible();
      expect(getRequestBodies(fetchMock, 'DELETE', API.model(MODEL_ARN))).toHaveLength(1);
    });
  });

  describe('Jobs tab', () => {
    it('should show the empty state of the Jobs tab', async () => {
      // Arrange
      mockApi({
        [API.modelOptions]: { body: MODEL_OPTIONS },
        [API.jobs]: { body: { jobs: [] } },
      });

      // Act
      renderApp(`${PAGE}?tab=jobs`);

      // Assert
      expect(await screen.findByText('No jobs')).toBeVisible();
      expect(screen.getByRole('tab', { name: 'Jobs' })).toHaveAttribute('aria-selected', 'true');
      expect(screen.getByRole('button', { name: 'Stop job' })).toBeDisabled();
      expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();
    });

    it('should link a completed job to its custom model and only name the model of a running one', async () => {
      // Arrange
      const running = createJob({
        arn: `${JOB_ARN}-running`,
        name: 'lc-running',
        status: 'InProgress',
        customModelName: 'lc-running-model',
        endTime: null,
      });
      mockApi({
        [API.modelOptions]: { body: MODEL_OPTIONS },
        [API.jobs]: { body: { jobs: [running, createJob()] } },
      });

      // Act
      renderApp(`${PAGE}?tab=jobs`);

      // Assert
      expect(await screen.findByRole('link', { name: 'lc-job' })).toHaveAttribute(
        'href',
        `${PAGE}/jobs/${encodeURIComponent(JOB_ARN)}`,
      );
      expect(screen.getByRole('link', { name: 'lc-model' })).toBeVisible();
      expect(screen.queryByRole('link', { name: 'lc-running-model' })).toBeNull();
      const row = within(screen.getByRole('row', { name: /lc-running/ }));
      expect(row.getByText('In progress')).toBeInTheDocument();
      expect(row.getByText('lc-running-model')).toBeInTheDocument();
      expect(await row.findByText('Nova Micro')).toBeInTheDocument();
    });

    it('should stop the selected job while it is in progress', async () => {
      // Arrange
      const user = userEvent.setup();
      const stopPath = `${API.job(JOB_ARN)}/stop`;
      const fetchMock = mockApi({
        [API.modelOptions]: { body: MODEL_OPTIONS },
        [API.jobs]: { body: { jobs: [createJob({ status: 'InProgress', endTime: null })] } },
        [`POST ${stopPath}`]: { status: 204 },
      });
      renderApp(`${PAGE}?tab=jobs`);
      await user.click(await screen.findByRole('radio', { name: 'Select lc-job' }));

      // Act
      await user.click(screen.getByRole('button', { name: 'Stop job' }));
      const dialog = await screen.findByRole('dialog', { name: 'Stop job lc-job?' });
      await user.click(within(dialog).getByRole('button', { name: 'Stop job' }));

      // Assert
      expect(await screen.findByText('Stopping customization job lc-job.')).toBeVisible();
      expect(getRequestBodies(fetchMock, 'POST', stopPath)).toHaveLength(1);
    });

    it('should keep Stop job disabled for a completed job', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({
        [API.modelOptions]: { body: MODEL_OPTIONS },
        [API.jobs]: { body: { jobs: [createJob()] } },
      });
      renderApp(`${PAGE}?tab=jobs`);

      // Act
      await user.click(await screen.findByRole('radio', { name: 'Select lc-job' }));

      // Assert
      expect(screen.getByRole('button', { name: 'Stop job' })).toBeDisabled();
    });
  });
});
