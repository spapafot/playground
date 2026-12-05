import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { mockApi, renderApp } from '../../../../test/test-utils';
import { API, BUILT_IN_CODE_INTERPRETER } from '../tools-test-data';

describe('Code interpreter pages', () => {
  it('should list only the built-in code interpreter, without Create or Delete', async () => {
    // Arrange
    mockApi({
      [API.codeInterpreter('aws.codeinterpreter.v1')]: {
        body: { codeInterpreter: BUILT_IN_CODE_INTERPRETER },
      },
    });

    // Act
    renderApp('/bedrock-agentcore/code-interpreter');

    // Assert
    expect(await screen.findByRole('link', { name: 'AgentCore Code Interpreter' })).toBeVisible();
    expect(
      screen.getByText('AWS built-in code interpreter sandbox for secure code execution'),
    ).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Create' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();
  });

  it('should show the details of the built-in code interpreter', async () => {
    // Arrange
    mockApi({
      [API.codeInterpreter('aws.codeinterpreter.v1')]: {
        body: { codeInterpreter: BUILT_IN_CODE_INTERPRETER },
      },
    });

    // Act
    renderApp('/bedrock-agentcore/code-interpreter/aws.codeinterpreter.v1');

    // Assert
    expect(
      await screen.findByRole('heading', { level: 1, name: 'AgentCore Code Interpreter' }),
    ).toBeVisible();
    expect(screen.getByText('Sandbox')).toBeVisible();
    expect(screen.getByText('aws.codeinterpreter.v1')).toBeVisible();
  });
});
