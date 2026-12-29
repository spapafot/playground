import { describe, expect, it } from 'vitest';

import { parameterNameFromArn, readListTab, readParameterTab, ssmPaths } from './ssm-paths';

const ARN_PREFIX = 'arn:aws:ssm:us-east-1:000000000000:parameter';

describe('ssmPaths', () => {
  it.each([
    ['/app/prod/url', '/ssm/parameters/%2Fapp%2Fprod%2Furl/overview'],
    ['key', '/ssm/parameters/key/overview'],
    ['api.key', '/ssm/parameters/api.key/overview'],
    ['create', '/ssm/parameters/create/overview'],
    ['..', '/ssm/parameters/%2F../overview'],
  ])('should keep the name %s in one segment', (name, path) => {
    expect(ssmPaths.parameter(name)).toBe(path);
  });

  it('should leave the default tab out of the list path', () => {
    expect(ssmPaths.listTab('my-parameters')).toBe('/ssm/parameters');
    expect(ssmPaths.publicService('ecs')).toBe('/ssm/parameters?tab=public-parameters&service=ecs');
  });
});

describe('parameterNameFromArn', () => {
  it.each([
    [`${ARN_PREFIX}/app/prod/url`, '/app/prod/url'],
    [`${ARN_PREFIX}/key`, 'key'],
    [`${ARN_PREFIX}/api.key`, 'api.key'],
    [`${ARN_PREFIX}/app/url:3`, '/app/url'],
    ['arn:aws:ssm:us-east-1::parameter/aws/service/ecs/ami', '/aws/service/ecs/ami'],
  ])('should read the name of %s', (arn, name) => {
    expect(parameterNameFromArn(arn)).toBe(name);
  });
});

describe('tabs in the URL', () => {
  it('should open the first tab for an unknown one', () => {
    expect(readParameterTab('history')).toBe('history');
    expect(readParameterTab('nope')).toBe('overview');
    expect(readParameterTab('constructor')).toBe('overview');
    expect(readListTab(new URLSearchParams('tab=settings'))).toBe('settings');
    expect(readListTab(new URLSearchParams('tab=nope'))).toBe('my-parameters');
  });
});
