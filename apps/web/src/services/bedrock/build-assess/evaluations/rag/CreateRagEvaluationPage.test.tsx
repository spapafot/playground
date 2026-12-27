import { fireEvent, screen, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../../../test/test-utils';
import {
  API,
  createEvaluationRoutes,
  KNOWLEDGE_BASE_ID,
  KNOWLEDGE_BASES_BODY,
  NOVA_PRO_ID,
  PAGES,
  ROLE_ARN,
} from '../../build-assess-test-data';
import { fill, selectNovaPro } from '../form/evaluation-test-steps';

const CREATE_PATH = `${PAGES.evaluations}/create-rag`;
const DATASET_URI = 's3://lc-bucket/prompts.jsonl';

async function openForm() {
  const fetchMock = mockApi({
    ...createEvaluationRoutes(),
    [API.knowledgeBases]: { body: KNOWLEDGE_BASES_BODY },
  });
  renderApp(CREATE_PATH);
  await screen.findByRole('textbox', { name: 'Evaluation name' });
  return fetchMock;
}

function fillLocations(): void {
  fill('Dataset for evaluation S3 URI', DATASET_URI);
  fill('Results for evaluation S3 URI', 's3://lc-bucket/results/');
}

async function chooseKnowledgeBase(user: UserEvent): Promise<void> {
  await user.click(screen.getByRole('button', { name: /Choose a Knowledge Base/ }));
  await user.click(await screen.findByRole('option', { name: /lc-docs/ }));
}

describe('CreateRagEvaluationPage', () => {
  it('should send the knowledge base, its configurations and the retrieval metrics', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = await openForm();

    // Act
    fill('Evaluation name', 'lc-rag');
    await selectNovaPro(user, 'Select model: Evaluator model');
    await chooseKnowledgeBase(user);
    await user.click(screen.getByRole('radio', { name: /Retrieval only/ }));
    await user.click(screen.getByRole('button', { name: 'configurations' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Configurations' }));
    await user.click(dialog.getByRole('checkbox', { name: 'Override default search' }));
    await user.click(dialog.getByRole('radio', { name: 'Semantic search only' }));
    fireEvent.change(dialog.getByRole('spinbutton'), { target: { value: '7' } });
    fireEvent.change(dialog.getByRole('textbox', { name: 'Key' }), { target: { value: 'year' } });
    await user.click(dialog.getByRole('button', { name: /Operator/ }));
    await user.click(await screen.findByRole('option', { name: 'greaterThan' }));
    fireEvent.change(dialog.getByRole('textbox', { name: 'Value' }), { target: { value: '2025' } });
    await user.click(dialog.getByRole('button', { name: 'Close' }));
    fillLocations();
    await user.click(screen.getByRole('button', { name: 'Create' }));

    // Assert
    expect(await screen.findByText('Evaluation job lc-eval created.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', API.jobs)).toEqual([
      {
        jobName: 'lc-rag',
        source: {
          type: 'knowledgeBase',
          knowledgeBaseId: KNOWLEDGE_BASE_ID,
          retrieval: {
            numberOfResults: 7,
            searchType: 'SEMANTIC',
            filter: { key: 'year', operator: 'greaterThan', value: 2025 },
          },
        },
        datasets: [
          {
            taskType: 'QuestionAndAnswer',
            name: 'prompts',
            s3Uri: DATASET_URI,
            metricNames: ['Builtin.ContextRelevance', 'Builtin.ContextCoverage'],
          },
        ],
        evaluatorModelIdentifier: NOVA_PRO_ID,
        outputS3Uri: 's3://lc-bucket/results/',
        roleArn: ROLE_ARN,
      },
    ]);
  });

  it('should send the source name and the response metrics for own responses', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = await openForm();

    // Act
    await selectNovaPro(user, 'Select model: Evaluator model');
    await user.click(screen.getByRole('radio', { name: /Bring your own inference responses/ }));
    expect(screen.queryByRole('button', { name: 'configurations' })).toBeNull();
    fill('Source name', 'my-rag');
    fillLocations();
    await user.click(screen.getByRole('button', { name: 'Create' }));
    await screen.findByText('Evaluation job lc-eval created.');

    // Assert
    expect(getRequestBodies(fetchMock, 'POST', API.jobs)).toMatchObject([
      {
        source: { type: 'ownRagResponses', name: 'my-rag', retrievalOnly: false },
        datasets: [{ metricNames: ['Builtin.Helpfulness', 'Builtin.Harmfulness'] }],
      },
    ]);
  });

  it('should show what is missing, also inside the configurations, and send nothing', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = await openForm();

    // Act
    await user.click(screen.getByRole('button', { name: 'configurations' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Configurations' }));
    fireEvent.change(dialog.getByRole('spinbutton'), { target: { value: '101' } });
    fireEvent.change(dialog.getByRole('textbox', { name: 'Key' }), { target: { value: 'year' } });
    expect(dialog.queryByText('Select an operator.')).toBeNull();
    await user.click(dialog.getByRole('button', { name: 'Close' }));
    await user.click(screen.getByRole('button', { name: 'Create' }));

    // Assert
    expect(screen.getByText('Choose a knowledge base.')).toBeInTheDocument();
    expect(screen.getByText('Select a response generator model.')).toBeInTheDocument();
    expect(
      screen.getByText('The configurations have values that are not valid.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', API.jobs)).toHaveLength(0);
    await user.click(screen.getByRole('button', { name: 'configurations' }));
    const reopened = within(await screen.findByRole('dialog', { name: 'Configurations' }));
    expect(reopened.getByText('Select an operator.')).toBeInTheDocument();
  });
});
