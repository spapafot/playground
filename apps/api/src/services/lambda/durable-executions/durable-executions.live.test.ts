import { afterAll, expect, it } from 'vitest';
import { describeLive } from '../../../test/live-emulator.js';
import { createLambdaLiveContext, LIVE_TEST_TIMEOUT_MS } from '../lambda-live-context.js';
import type {
  DurableExecutionDetail,
  DurableExecutionEvent,
  DurableExecutionSummary,
} from './durable-executions-service.js';

const PYTHON = 'python3.14';
const WAITING_CODE = `from aws_durable_execution_sdk_python import DurableContext, durable_execution, durable_step
from aws_durable_execution_sdk_python.config import Duration

@durable_step
def greet(step_context, name):
    return 'Hello ' + name

@durable_execution
def lambda_handler(event, context: DurableContext):
    message = context.step(greet(event.get('name', 'world')))
    context.wait(Duration.from_seconds(event.get('wait', 1)), name='pause')
    return message
`;

describeLive('Lambda durable executions against the live emulator', () => {
  const live = createLambdaLiveContext();

  afterAll(() => live.cleanUp(), LIVE_TEST_TIMEOUT_MS);

  it(
    'should list, read and stop the executions of a durable function',
    async () => {
      // Arrange
      const functionName = await live.createFunction({
        runtime: PYTHON,
        code: WAITING_CODE,
        settings: { durable: { executionTimeout: 600, retentionPeriodInDays: 1 } },
      });
      const executionsPath = `/lambda/functions/${functionName}/durable-executions`;
      const invokePath = `/lambda/functions/${functionName}/invoke`;
      await live.expectOk(invokePath, 'POST', { payload: '{"name":"quick","wait":1}' });
      await live.expectOk(invokePath, 'POST', {
        payload: '{"name":"slow","wait":300}',
        invocationType: 'Event',
      });
      const running = await live.waitFor('the waiting execution', async () => {
        const { executions } = await live.expectOk<{ executions: DurableExecutionSummary[] }>(
          `${executionsPath}?status=RUNNING`,
        );
        return executions[0];
      });
      const runningPath = `${executionsPath}/${encodeURIComponent(running.arn)}`;

      // Act
      await live.expectOk(`${runningPath}/stop`, 'POST');
      const { executions } = await live.expectOk<{ executions: DurableExecutionSummary[] }>(
        executionsPath,
      );
      const succeeded = executions.find((execution) => execution.status === 'SUCCEEDED');
      const { execution } = await live.expectOk<{ execution: DurableExecutionDetail }>(
        `${executionsPath}/${encodeURIComponent(succeeded?.arn ?? '')}`,
      );
      const { events } = await live.expectOk<{ events: DurableExecutionEvent[] }>(
        `${executionsPath}/${encodeURIComponent(succeeded?.arn ?? '')}/history`,
      );
      const { execution: stopped } = await live.expectOk<{ execution: DurableExecutionDetail }>(
        runningPath,
      );

      // Assert
      expect(executions.map((item) => item.status).sort()).toEqual(['STOPPED', 'SUCCEEDED']);
      expect(execution).toMatchObject({
        version: '$LATEST',
        input: '{"name":"quick","wait":1}',
        result: '"Hello quick"',
        executionTimeout: 600,
      });
      expect(events.map((event) => event.eventType)).toEqual([
        'ExecutionStarted',
        'StepStarted',
        'StepSucceeded',
        'WaitStarted',
        'WaitSucceeded',
        'ExecutionSucceeded',
      ]);
      expect(events.find((event) => event.eventType === 'WaitStarted')?.waitSeconds).toBe(1);
      expect(stopped.status).toBe('STOPPED');
      expect(stopped.endedAt).not.toBeNull();
    },
    LIVE_TEST_TIMEOUT_MS,
  );
});
