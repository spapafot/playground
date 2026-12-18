import { describe, expect, it } from 'vitest';

import { lambdaPaths } from './lambda-paths';
import { RESOURCE_ROUTES } from './resource-routes';

function crumbsFor(path: string, params: Record<string, string>): string[] {
  const route = RESOURCE_ROUTES.find((item) => item.path === path);
  return route?.breadcrumbs(params, new URLSearchParams()).map((crumb) => crumb.text) ?? [];
}

describe('RESOURCE_ROUTES', () => {
  it.each([
    [lambdaPaths.editCapacityProviderPattern, { provider: 'fleet' }, 'Capacity providers', 'fleet'],
    [
      lambdaPaths.editNetworkConnectorPattern,
      { connector: 'egress' },
      'Network connectors',
      'egress',
    ],
    [
      lambdaPaths.editCodeSigningConfigPattern,
      { arn: 'arn:aws:lambda:us-east-1:000000000000:code-signing-config:csc-1' },
      'Code signing configurations',
      'csc-1',
    ],
    [lambdaPaths.editEventSourceMappingPattern, { uuid: 'abc' }, 'Event source mappings', 'abc'],
  ])('should lead an edit page at %s through its resource', (path, params, list, resource) => {
    expect(crumbsFor(path, params)).toEqual([list, resource, 'Edit']);
  });

  it('should lead Create version through its layer', () => {
    expect(crumbsFor(lambdaPaths.createLayerVersionPattern, { layer: 'shared' })).toEqual([
      'Layers',
      'shared',
      'Create version',
    ]);
  });
});
