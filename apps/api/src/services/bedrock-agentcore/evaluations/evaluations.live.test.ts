import { UpdateEvaluatorCommand } from '@aws-sdk/client-bedrock-agentcore-control';
import { expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import { createLiveLambdaHelpers, LAMBDA_LIVE_TEST_TIMEOUT_MS } from '../../../test/live-lambda.js';
import {
  createLiveLogGroup,
  deleteLiveLogGroup,
  deleteLiveRole,
  liveControlClient,
  sendLive,
  underscoreName,
  waitFor,
} from '../agentcore-live-helpers.js';

const ANSWER = 'Judge {assistant_turn}';
const JUDGE = {
  instructions: ANSWER,
  modelId: 'amazon.nova-lite-v1:0',
  maxTokens: 100,
  ratingScale: { type: 'CATEGORICAL', levels: [{ label: 'Good', definition: 'Polite' }] },
};

interface EvaluatorBody {
  evaluator: { id: string; updatedAt: string };
}

interface ConfigurationBody {
  evaluationConfiguration: {
    id: string;
    status: string;
    updatedAt: string;
    outputLogGroupName: string;
  };
}

async function createEvaluator(name: string): Promise<EvaluatorBody['evaluator']> {
  const { status, body } = await sendLive('/evaluators', 'POST', {
    name,
    level: 'TRACE',
    judge: JUDGE,
  });
  expect(status).toBe(201);
  return (body as unknown as EvaluatorBody).evaluator;
}

async function createRole(roleName: string): Promise<string> {
  const { body } = await sendLive('/service-roles', 'POST', { roleName });
  return (body as unknown as { role: { arn: string } }).role.arn;
}

describeLive('evaluators', () => {
  it('should list the built-in evaluators and keep what an update does not name', async () => {
    // Arrange
    const { id } = await createEvaluator(underscoreName('lc_ac_eval'));
    const path = `/evaluators/${id}`;
    try {
      const { body: list } = await sendLive('/evaluators');
      expect(list).toMatchObject({
        evaluators: expect.arrayContaining([
          expect.objectContaining({ id: 'Builtin.Correctness', type: 'Builtin', isLocked: true }),
          expect.objectContaining({ id, type: 'Custom', isLocked: false }),
        ]),
      });
      // A setting that no form of Playground has
      await liveControlClient().send(
        new UpdateEvaluatorCommand({
          evaluatorId: id,
          evaluatorConfig: {
            llmAsAJudge: {
              instructions: ANSWER,
              ratingScale: { categorical: [{ label: 'Good', definition: 'Polite' }] },
              modelConfig: {
                bedrockEvaluatorModelConfig: {
                  modelId: 'amazon.nova-lite-v1:0',
                  inferenceConfig: { maxTokens: 100, stopSequences: ['END'] },
                },
              },
            },
          },
        }),
      );

      // Act
      const { body } = await sendLive(path, 'PATCH', { judge: { maxTokens: null } });

      // Assert
      expect(body).toMatchObject({
        evaluator: {
          judge: {
            instructions: ANSWER,
            modelId: 'amazon.nova-lite-v1:0',
            maxTokens: null,
            otherSettings: ['stopSequences'],
          },
        },
      });
    } finally {
      expect((await sendLive(path, 'DELETE')).status).toBe(204);
    }
  });
});

describeLive('evaluators that call a Lambda function', () => {
  it(
    'should keep the function when only the timeout changes, and take a judge in its place',
    async () => {
      // Arrange
      const { createLoggingFunction, deleteLoggingFunction } = createLiveLambdaHelpers(liveApp());
      const functionName = uniqueName('lc-ac-judge');
      let path = '';
      try {
        const functionArn = await createLoggingFunction(functionName);
        const { status, body } = await sendLive('/evaluators', 'POST', {
          name: underscoreName('lc_ac_code'),
          level: 'TRACE',
          lambda: { functionArn },
        });
        expect(status).toBe(201);
        const { id, updatedAt } = (body as unknown as EvaluatorBody).evaluator;
        path = `/evaluators/${id}`;

        // Act
        const saved = await sendLive(path, 'PATCH', {
          lambda: { timeoutSeconds: 30 },
          loaded: { updatedAt },
        });
        const judged = await sendLive(path, 'PATCH', { judge: JUDGE });

        // Assert
        expect(judged.body, JSON.stringify(judged.body)).toMatchObject({
          evaluator: { judge: { instructions: ANSWER }, lambda: null },
        });
        expect(saved.body).toMatchObject({
          evaluator: { judge: null, lambda: { functionArn, timeoutSeconds: 30 } },
        });
      } finally {
        if (path) await sendLive(path, 'DELETE');
        await deleteLoggingFunction(functionName);
      }
    },
    LAMBDA_LIVE_TEST_TIMEOUT_MS,
  );
});

describeLive('evaluation configurations', () => {
  it('should keep the rule of a configuration, refuse an old page, and lock its evaluator', async () => {
    // Arrange
    const roleName = uniqueName('lc-ac-evaluation');
    const evaluator = await createEvaluator(underscoreName('lc_ac_eval'));
    // The service refuses the name of a log group that does not exist
    const logGroupName = `/aws/${uniqueName('lc-ac-shop')}`;
    await createLiveLogGroup(logGroupName);
    // The form keeps the last two, which it would refuse, when they are stored
    const filters = [
      { key: 'tokens', operator: 'GreaterThan', value: 100 },
      { key: 'user', operator: 'Equals', value: '' },
      { key: 'cost', operator: 'GreaterThan', value: 1e-7 },
    ];
    let path = '';
    let resultsLogGroup = '';
    try {
      const { status, body } = await sendLive('/evaluation-configurations', 'POST', {
        name: underscoreName('lc_ac_live'),
        serviceNames: ['lc-shop.DEFAULT'],
        logGroupNames: [logGroupName],
        evaluatorIds: ['Builtin.Correctness', evaluator.id],
        samplingPercentage: 10,
        sessionTimeoutMinutes: 15,
        filters,
        roleArn: await createRole(roleName),
        isEnabled: true,
      });
      expect(status, JSON.stringify(body)).toBe(201);
      const { evaluationConfiguration } = body as unknown as ConfigurationBody;
      path = `/evaluation-configurations/${evaluationConfiguration.id}`;
      resultsLogGroup = evaluationConfiguration.outputLogGroupName;
      const read = async () =>
        ((await sendLive(path)).body as unknown as ConfigurationBody).evaluationConfiguration;
      const isActive = ({ status: current }: { status: string }) => current === 'ACTIVE';
      const { updatedAt } = await waitFor(read, isActive);

      // Act
      const loaded = { updatedAt };
      const saved = await sendLive(path, 'PATCH', { samplingPercentage: 20, loaded });
      await waitFor(read, isActive);
      const refused = await sendLive(path, 'PATCH', { samplingPercentage: 30, loaded });
      const locked = await sendLive(`/evaluators/${evaluator.id}`);
      const byPrefix = { logGroupNames: [], logGroupNamePrefixes: ['/aws/lc-ac'] };
      const switched = await sendLive(path, 'PATCH', byPrefix);
      const stored = await waitFor(read, isActive);

      // Assert
      expect(saved.body).toMatchObject({
        evaluationConfiguration: {
          samplingPercentage: 20,
          sessionTimeoutMinutes: 15,
          filters,
        },
      });
      expect(switched.status, JSON.stringify(switched.body)).toBe(200);
      expect(stored).toMatchObject({ ...byPrefix, serviceNames: ['lc-shop.DEFAULT'] });
      expect(refused.status).toBe(409);
      expect(refused.body).toMatchObject({ error: { code: 'ChangedSinceOpened' } });
      expect(locked.body).toMatchObject({ evaluator: { isLocked: true } });
    } finally {
      if (path) expect((await sendLive(path, 'DELETE')).status).toBe(204);
      await sendLive(`/evaluators/${evaluator.id}`, 'DELETE');
      await deleteLiveRole(roleName);
      for (const name of [logGroupName, resultsLogGroup]) await deleteLiveLogGroup(name);
    }
  });
});
