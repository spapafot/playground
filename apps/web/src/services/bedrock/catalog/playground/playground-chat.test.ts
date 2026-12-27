import { describe, expect, it } from 'vitest';

import { emptyChat, RUNNING_REPLY, transcriptText } from './playground-chat';

describe('transcriptText', () => {
  it('should mark the replies that were stopped or failed', () => {
    // Arrange
    const turn = { modelName: 'Nova Pro' };
    const chat = {
      ...emptyChat(1),
      turns: [
        { ...turn, id: 1, prompt: 'One', reply: { ...RUNNING_REPLY, status: 'stopped' as const } },
        {
          ...turn,
          id: 2,
          prompt: 'Two',
          reply: {
            ...RUNNING_REPLY,
            text: 'Half',
            status: 'failed' as const,
            errorMessage: 'Too many requests',
          },
        },
      ],
    };

    // Act
    const text = transcriptText(chat);

    // Assert
    expect(text).toBe(
      'User: One\n\nNova Pro: [Stopped]\n\nUser: Two\n\nNova Pro: Half [Failed: Too many requests]',
    );
  });
});
