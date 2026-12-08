import { describe, expect, it } from 'vitest';

import { ecsPaths, readTab, SERVICE_TAB_IDS } from './ecs-paths';

describe('ecsPaths', () => {
  it('should open a revision page from "family:revision"', () => {
    expect(ecsPaths.taskDefinition('web-app:3')).toBe('/ecs/task-definitions/web-app/3');
  });

  it('should open the family page when the task definition has no revision', () => {
    expect(ecsPaths.taskDefinition('web-app')).toBe('/ecs/task-definitions/web-app');
  });

  it('should keep the open tab in ?tab=', () => {
    expect(ecsPaths.service('main', 'api', 'events')).toBe(
      '/ecs/clusters/main/services/api?tab=events',
    );
    expect(ecsPaths.revision('web-app', 3, 'json')).toBe(
      '/ecs/task-definitions/web-app/3?tab=json',
    );
  });

  it('should build sub-pages without the tab', () => {
    expect(ecsPaths.updateService('main', 'api')).toBe('/ecs/clusters/main/services/api/update');
    expect(ecsPaths.updateCluster('main')).toBe('/ecs/clusters/main/update');
  });
});

describe('readTab', () => {
  it('should read a known tab', () => {
    expect(readTab(new URLSearchParams('tab=events'), SERVICE_TAB_IDS)).toBe('events');
  });

  it('should fall back to the first tab for a missing or unknown one', () => {
    expect(readTab(new URLSearchParams(), SERVICE_TAB_IDS)).toBe('tasks');
    expect(readTab(new URLSearchParams('tab=nope'), SERVICE_TAB_IDS)).toBe('tasks');
  });
});
