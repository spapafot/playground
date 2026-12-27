import { expect, it } from 'vitest';
import { describeLive } from '../../../test/live-emulator.js';
import { sendLive } from '../agentcore-live-helpers.js';

const TIMEOUT_SECONDS = 60;

/** The status of a session as the list shows it. */
async function listedStatus(path: string, id: string): Promise<string | undefined> {
  const { body } = await sendLive(path);
  const { sessions } = body as { sessions: { id: string; status: string }[] };
  return sessions.find((session) => session.id === id)?.status;
}

async function start(path: string): Promise<string> {
  const { status, body } = await sendLive(path, 'POST', {
    name: 'lc-ac-session',
    timeoutSeconds: TIMEOUT_SECONDS,
  });
  expect(status).toBe(201);
  return (body as { session: { id: string } }).session.id;
}

describeLive('tool sessions', () => {
  it('should start, list and stop a session of the built-in browser', async () => {
    const path = '/browsers/aws.browser.v1/sessions';
    const id = await start(path);
    expect(await listedStatus(path, id)).toBe('READY');
    expect((await sendLive(`${path}/${id}/stop`, 'POST')).status).toBe(204);
    expect(await listedStatus(path, id)).toBe('TERMINATED');
    expect((await sendLive(`${path}/${id}/stop`, 'POST')).status).toBe(409);
  });

  it('should keep the variables of a code session between two runs', async () => {
    // Arrange
    const path = '/code-interpreters/aws.codeinterpreter.v1/sessions';
    const id = await start(path);
    const run = async (language: string, code: string) =>
      (await sendLive(`${path}/${id}/invocations`, 'POST', { language, code })).body;

    // Act
    await run('PYTHON', 'answer = 41');
    const printed = await run('PYTHON', 'print(answer + 1)');
    const failed = await run('JAVASCRIPT', 'missing()');
    const command = await run('SHELL', 'echo hello');
    const { body } = await sendLive(`${path}/${id}`);
    await sendLive(`${path}/${id}/stop`, 'POST');

    // Assert
    expect(printed).toMatchObject({ result: { output: '42\n', exitCode: 0, isError: false } });
    expect(failed).toMatchObject({
      result: { output: '', errorOutput: expect.stringContaining('missing'), isError: true },
    });
    expect(command).toMatchObject({ result: { output: 'hello\n', exitCode: 0 } });
    expect(body).toMatchObject({ session: { status: 'READY', timeoutSeconds: TIMEOUT_SECONDS } });
    expect(await listedStatus(path, id)).toBe('TERMINATED');
  });
});
