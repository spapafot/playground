import { afterAll, beforeAll, expect, it } from 'vitest';
import { describeLive } from '../../../test/live-emulator.js';
import { sendLive, underscoreName, waitFor } from '../agentcore-live-helpers.js';

describeLive('memory contents', () => {
  let page = '';

  beforeAll(async () => {
    const { body } = await sendLive('/memories', 'POST', {
      name: underscoreName('lc_ac_contents'),
      eventExpiryDays: 30,
      strategies: [],
    });
    page = `/memories/${(body as { memory: { id: string } }).memory.id}`;
    await waitFor(
      () => sendLive(page),
      ({ body: read }) => (read as { memory: { status: string } }).memory.status === 'ACTIVE',
    );
  });

  afterAll(async () => {
    await sendLive(page, 'DELETE');
  });

  it('should keep the events of an actor per session and delete one', async () => {
    // Arrange
    const actorId = 'team/user-1';
    const session = `actorId=${encodeURIComponent(actorId)}&sessionId=s1`;
    const create = (role: string, text: string) =>
      sendLive(`${page}/events`, 'POST', { actorId, sessionId: 's1', role, text });

    // Act
    const first = await create('USER', 'Hello');
    await create('ASSISTANT', 'Hi there');
    const { event } = first.body as { event: { id: string } };
    const removal = await sendLive(
      `${page}/events/${encodeURIComponent(event.id)}?${session}`,
      'DELETE',
    );

    // Assert
    expect(first.status).toBe(201);
    expect(removal.status).toBe(204);
    expect((await sendLive(`${page}/actors`)).body).toEqual({ actors: [{ id: actorId }] });
    const sessions = await sendLive(`${page}/sessions?actorId=${encodeURIComponent(actorId)}`);
    expect(sessions.body).toEqual({ sessions: [{ id: 's1', createdAt: expect.any(String) }] });
    expect((await sendLive(`${page}/events?${session}`)).body).toEqual({
      events: [
        expect.objectContaining({
          sessionId: 's1',
          parts: [{ role: 'ASSISTANT', text: 'Hi there' }],
        }),
      ],
    });
  });

  it('should change the text of a record, refuse an old state, and find it by a search', async () => {
    // Arrange
    const created = await sendLive(`${page}/records`, 'POST', {
      text: 'The user likes tea',
      namespace: '/users/1',
    });
    expect(created.status).toBe(201);
    const { record } = created.body as { record: { id: string } };
    const recordPath = `${page}/records/${record.id}`;
    const save = (text: string) =>
      sendLive(recordPath, 'PATCH', { text, loaded: { text: 'The user likes tea' } });

    // Act
    const saved = await save('The user likes coffee');
    const refused = await save('The user likes water');
    const found = await sendLive(`${page}/records?namespacePath=/users&query=coffee`);

    // Assert
    const stored = expect.objectContaining({
      id: record.id,
      text: 'The user likes coffee',
      namespaces: ['/users/1/'],
    });
    expect(saved).toEqual({ status: 200, body: { record: stored } });
    expect(refused.status).toBe(409);
    expect(found.body).toEqual({ records: [expect.objectContaining({ id: record.id, score: 1 })] });
    expect((await sendLive(recordPath, 'DELETE')).status).toBe(204);
    expect((await sendLive(`${page}/records`)).body).toEqual({ records: [] });
  });
});
