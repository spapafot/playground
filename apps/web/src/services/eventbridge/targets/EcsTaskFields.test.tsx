import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { buildEcsTask, ecsTaskToDraft, validateEcsTask, type EcsTask } from './ecs-task-model';
import { EcsTaskFields } from './EcsTaskFields';

/** A task that a capacity provider strategy places. */
const STRATEGY_TASK: EcsTask = {
  taskDefinitionArn: 'arn:aws:ecs:us-east-1:000000000000:task-definition/report:1',
  taskCount: 1,
  launchType: null,
  subnets: [],
  securityGroups: [],
  assignPublicIp: false,
};

describe('EcsTaskFields', () => {
  it('should show a missing launch type as not set', () => {
    // Act
    render(<EcsTaskFields value={ecsTaskToDraft(STRATEGY_TASK)} errors={{}} onChange={vi.fn()} />);

    // Assert
    expect(screen.getByRole('button', { name: /Launch type/ })).toHaveTextContent('Not set');
  });

  it('should send a missing launch type back as missing, without asking for subnets', () => {
    // Arrange
    const draft = ecsTaskToDraft(STRATEGY_TASK);

    // Act and Assert
    expect(validateEcsTask(draft)).toEqual({});
    expect(buildEcsTask(draft)).toEqual(STRATEGY_TASK);
  });
});
