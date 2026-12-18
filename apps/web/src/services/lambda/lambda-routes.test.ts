import { describe, expect, it } from 'vitest';

import { lambdaPaths } from './lambda-paths';
import { lambdaService } from './lambda-service';

const FUNCTION_NAME = 'orders-api';
const VERSION_QUERY = new URLSearchParams('qualifier=1');

function crumbsFor(path: string, searchParams: URLSearchParams, params = {}): string[] {
  const route = lambdaService.routes.find((item) => item.path === path);
  return (
    route
      ?.breadcrumbs({ name: FUNCTION_NAME, ...params }, searchParams)
      .map((crumb) => crumb.text) ?? []
  );
}

describe('Lambda function form routes', () => {
  it.each([
    [lambdaPaths.addPermissionsPattern, 'Add permissions', {}],
    [lambdaPaths.editPermissionsPattern, 'Edit permissions', { sid: 'allow-sns' }],
    [lambdaPaths.addDestinationPattern, 'Add destination', {}],
    [lambdaPaths.editAsyncInvocationPattern, 'Edit asynchronous configuration', {}],
    [lambdaPaths.editTriggerPattern, 'Edit trigger', { uuid: 'abc' }],
    [lambdaPaths.addTriggerPattern, 'Add triggers', {}],
  ])('should lead %s of a version through the version', (path, title, params) => {
    expect(crumbsFor(path, VERSION_QUERY, params)).toEqual([
      'Event Functions',
      FUNCTION_NAME,
      'Version 1',
      title,
    ]);
  });

  it('should show only "Add triggers" for a trigger of the function, as the console does', () => {
    expect(crumbsFor(lambdaPaths.addTriggerPattern, new URLSearchParams())).toEqual([
      'Add triggers',
    ]);
  });
});
