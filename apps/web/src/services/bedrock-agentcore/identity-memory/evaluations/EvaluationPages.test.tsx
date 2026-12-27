import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import {
  createBuiltInEvaluator,
  createEvaluator,
  EVALUATIONS_API,
  EVALUATOR_ID,
  EVALUATOR_NAME,
} from '../../evaluations/evaluations-test-data';
import { API, createBatchEvaluation, EVALUATION_ID } from '../identity-memory-test-data';

const PAGE = '/bedrock-agentcore/evaluations';

describe('Evaluations', () => {
  describe('EvaluationsPage', () => {
    it('should show the Batch evaluation tab with its empty state', async () => {
      // Arrange
      mockApi({ [API.batchEvaluations]: { body: { batchEvaluations: [] } } });

      // Act
      renderApp(PAGE);

      // Assert
      expect(await screen.findByText('No batch evaluations available')).toBeVisible();
      expect(screen.getByRole('tab', { name: 'Batch evaluation' })).toBeVisible();
      expect(screen.queryByRole('button', { name: 'Compare' })).toBeNull();
      expect(screen.getAllByRole('button', { name: 'Create batch evaluation' })).toHaveLength(2);
      expect(document.title).toBe('Evaluations | Amazon Bedrock AgentCore | us-east-1');
    });

    it('should list each evaluation with its evaluators and status', async () => {
      // Arrange
      mockApi({
        [API.batchEvaluations]: { body: { batchEvaluations: [createBatchEvaluation()] } },
      });

      // Act
      renderApp(PAGE);

      // Assert
      const link = await screen.findByRole('link', { name: 'lc_eval' });
      expect(link).toHaveAttribute('href', `${PAGE}/batch-evaluations/${EVALUATION_ID}`);
      const row = within(screen.getByRole('row', { name: /lc_eval/ }));
      expect(row.getByText('Completed')).toBeInTheDocument();
      expect(row.getByText('Builtin.Helpfulness, Builtin.Correctness')).toBeInTheDocument();
      expect(row.getByText('Nightly run')).toBeInTheDocument();
    });

    it('should drop a selected evaluation that is gone after a refresh', async () => {
      // Arrange
      const user = userEvent.setup();
      let batchEvaluations = [createBatchEvaluation()];
      mockApi({ [API.batchEvaluations]: () => ({ body: { batchEvaluations } }) });
      renderApp(PAGE);
      await user.click(await screen.findByRole('checkbox', { name: 'Select lc_eval' }));
      expect(screen.getByRole('button', { name: 'Delete' })).toBeEnabled();

      // Act
      batchEvaluations = [];
      await user.click(screen.getByRole('button', { name: 'Refresh batch evaluations' }));

      // Assert
      await waitFor(() => expect(screen.getByRole('button', { name: 'Delete' })).toBeDisabled());
    });

    it('should delete the selected evaluations', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        [`GET ${API.batchEvaluations}`]: {
          body: { batchEvaluations: [createBatchEvaluation()] },
        },
        [`DELETE ${API.batchEvaluation(EVALUATION_ID)}`]: { status: 204 },
      });
      renderApp(PAGE);
      await user.click(await screen.findByRole('checkbox', { name: 'Select lc_eval' }));

      // Act
      await user.click(screen.getByRole('button', { name: 'Delete' }));
      const dialog = await screen.findByRole('dialog', { name: 'Delete lc_eval?' });
      await user.type(within(dialog).getByRole('textbox'), 'delete');
      await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

      // Assert
      expect(await screen.findByText('Batch evaluation lc_eval deleted.')).toBeVisible();
      expect(
        getRequestBodies(fetchMock, 'DELETE', API.batchEvaluation(EVALUATION_ID)),
      ).toHaveLength(1);
    });
  });

  describe('CreateBatchEvaluationPage', () => {
    it('should start an evaluation of the CloudWatch Logs data source', async () => {
      // Arrange
      const user = userEvent.setup();
      const started = createBatchEvaluation({ status: 'PENDING' });
      const evaluators = [createBuiltInEvaluator('Builtin.Helpfulness'), createEvaluator()];
      const fetchMock = mockApi({
        [EVALUATIONS_API.evaluators]: { body: { evaluators } },
        [`POST ${API.batchEvaluations}`]: { status: 201, body: { batchEvaluation: started } },
        [API.batchEvaluation(EVALUATION_ID)]: { body: { batchEvaluation: started } },
      });
      renderApp(`${PAGE}/batch-evaluations/create`);

      // Act
      await user.type(await screen.findByPlaceholderText('Enter a name'), 'lc_eval');
      expect(screen.getByText(/The emulator runs no evaluators/)).toBeVisible();
      await user.click(screen.getByRole('button', { name: 'Create batch evaluation' }));
      expect(screen.getAllByText('Choose 1 to 10 evaluators.').length).toBeGreaterThan(1);
      expect(screen.getByText('Enter at least one service name.')).toBeVisible();
      expect(screen.getByText('Enter at least one.')).toBeVisible();
      await user.click(screen.getByRole('button', { name: /Choose evaluators/ }));
      await user.click(await screen.findByRole('option', { name: /Builtin\.Helpfulness/ }));
      await user.click(screen.getByRole('option', { name: new RegExp(EVALUATOR_NAME) }));
      fireEvent.change(screen.getByPlaceholderText('<agent name>.DEFAULT'), {
        target: { value: 'lc_agent.DEFAULT\n' },
      });
      await user.click(screen.getByRole('radio', { name: /^Name prefixes/ }));
      fireEvent.change(screen.getByRole('textbox', { name: 'Log group name prefixes' }), {
        target: { value: '/aws/lc' },
      });
      fireEvent.change(screen.getByPlaceholderText('<session id>'), {
        target: { value: 'session-1\nsession-2' },
      });
      await user.click(screen.getByRole('button', { name: 'Create batch evaluation' }));

      // Assert
      expect(await screen.findByText('Batch evaluation lc_eval started.')).toBeVisible();
      expect(getRequestBodies(fetchMock, 'POST', API.batchEvaluations)).toEqual([
        {
          name: 'lc_eval',
          evaluatorIds: ['Builtin.Helpfulness', EVALUATOR_ID],
          serviceNames: ['lc_agent.DEFAULT'],
          logGroupNames: [],
          logGroupNamePrefixes: ['/aws/lc'],
          sessionIds: ['session-1', 'session-2'],
        },
      ]);
    });
  });

  describe('BatchEvaluationDetailsPage', () => {
    it('should show the data source and stop a pending evaluation', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        [`GET ${API.batchEvaluation(EVALUATION_ID)}`]: {
          body: { batchEvaluation: createBatchEvaluation({ status: 'PENDING' }) },
        },
        [`POST ${API.batchEvaluation(EVALUATION_ID)}/stop`]: { status: 204 },
      });
      renderApp(`${PAGE}/batch-evaluations/${EVALUATION_ID}`);
      expect(await screen.findByText('lc_agent.DEFAULT')).toBeVisible();
      expect(screen.getByText('/aws/bedrock-agentcore/runtimes/lc')).toBeVisible();
      expect(screen.getByRole('button', { name: 'Delete' })).toBeDisabled();

      // Act
      await user.click(screen.getByRole('button', { name: 'Stop' }));

      // Assert
      expect(await screen.findByText('Stopping batch evaluation lc_eval.')).toBeVisible();
      expect(
        getRequestBodies(fetchMock, 'POST', `${API.batchEvaluation(EVALUATION_ID)}/stop`),
      ).toHaveLength(1);
    });

    it('should show the results and errors when the emulator returns them', async () => {
      // Arrange
      mockApi({
        [API.batchEvaluation(EVALUATION_ID)]: {
          body: {
            batchEvaluation: createBatchEvaluation({
              status: 'COMPLETED_WITH_ERRORS',
              errorDetails: ['One session had no spans'],
              results: {
                sessionsCompleted: 3,
                sessionsInProgress: null,
                sessionsFailed: 1,
                sessionsIgnored: null,
                totalSessions: 4,
                evaluators: [
                  {
                    evaluatorId: 'Builtin.Helpfulness',
                    averageScore: 0.75,
                    totalEvaluated: 3,
                    totalFailed: 1,
                  },
                ],
              },
            }),
          },
        },
      });

      // Act
      renderApp(`${PAGE}/batch-evaluations/${EVALUATION_ID}`);

      // Assert
      expect(await screen.findByText('One session had no spans')).toBeVisible();
      expect(screen.getByText('Completed with errors')).toBeVisible();
      expect(screen.getByText('0.75')).toBeVisible();
      expect(screen.queryByRole('button', { name: 'Stop' })).toBeNull();
    });
  });
});
