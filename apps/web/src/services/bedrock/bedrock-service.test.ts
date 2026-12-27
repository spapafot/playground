import { describe, expect, it } from 'vitest';

import { bedrockService } from './bedrock-service';

const FORM_SEGMENT = /^(create|edit|import|new)/;

describe('bedrockService routes', () => {
  it('should close the side navigation on every create, edit and import page', () => {
    const formRoutes = bedrockService.routes.filter((route) =>
      FORM_SEGMENT.test(route.path.slice(route.path.lastIndexOf('/') + 1)),
    );

    const openFormPaths = formRoutes
      .filter((route) => route.closesNavigation !== true)
      .map((route) => route.path);
    expect(formRoutes.length).toBeGreaterThan(0);
    expect(openFormPaths).toEqual([]);
  });
});
