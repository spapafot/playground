import { describe, expect, it } from 'vitest';

import { FUNCTION_ARN } from '../apigateway-test-data';
import type { RestResource } from '../apigateway-types';
import {
  buildCreateRestApiInput,
  buildMethodIntegration,
  buildResourceTree,
  buildTestPath,
  changeEndpointType,
  childPath,
  createDefaultMethodValues,
  createDefaultRestApiValues,
  formatResponseBody,
  formatTimeout,
  parseHeaderLines,
  pathParameters,
  securityPolicyOptions,
  validateCreateRestApi,
  validateResourceName,
} from './rest-api-model';

function resource(id: string, parentId: string | null, path: string): RestResource {
  const pathPart = path === '/' ? null : (path.split('/').pop() ?? null);
  return { id, parentId, pathPart, path, methods: [] };
}

describe('buildResourceTree', () => {
  it('should list children right after their parent even when a sibling sorts between them', () => {
    // Arrange
    const resources = [
      resource('dash', 'root', '/pets-x'),
      resource('pet', 'pets', '/pets/{petId}'),
      resource('root', null, '/'),
      resource('pets', 'root', '/pets'),
    ];

    // Act
    const tree = buildResourceTree(resources);

    // Assert
    expect(tree.map(({ resource: node, depth, label }) => [node.id, depth, label])).toEqual([
      ['root', 0, '/'],
      ['pets', 1, '/pets'],
      ['pet', 2, '/{petId}'],
      ['dash', 1, '/pets-x'],
    ]);
  });
});

describe('childPath', () => {
  it('should not double the slash under the root', () => {
    expect(childPath('/', 'pets')).toBe('/pets');
    expect(childPath('/pets', '{petId}')).toBe('/pets/{petId}');
  });
});

describe('validateResourceName', () => {
  it.each([
    ['orders', false, undefined],
    ['{id}', false, undefined],
    ['{proxy+}', true, undefined],
  ])('should accept %s (proxy %s)', (name, isProxy, expected) => {
    expect(validateResourceName(name, isProxy)).toBe(expected);
  });

  it('should refuse a proxy resource that is not a greedy parameter', () => {
    expect(validateResourceName('{id}', true)).toMatch(/greedy path parameter/);
  });

  it('should refuse an empty name', () => {
    expect(validateResourceName(' ', false)).toBe('Enter a resource name.');
  });
});

describe('create REST API values', () => {
  it('should switch a Private API to dualstack and drop a policy the new type lacks', () => {
    // Arrange
    const values = {
      ...createDefaultRestApiValues(),
      securityPolicy: 'SecurityPolicy_TLS13_1_3_2025_09',
    };

    // Act
    const edge = changeEndpointType(values, 'EDGE');
    const privateApi = changeEndpointType(values, 'PRIVATE');

    // Assert
    expect(edge.securityPolicy).toBeNull();
    expect(privateApi).toMatchObject({
      ipAddressType: 'dualstack',
      securityPolicy: 'SecurityPolicy_TLS13_1_3_2025_09',
    });
  });

  it('should offer only edge policies plus the classic ones for Edge-optimized APIs', () => {
    expect(securityPolicyOptions('EDGE').every((policy) => /EDGE$|^TLS_1_[02]$/.test(policy))).toBe(
      true,
    );
  });

  it('should leave out an empty description and an unset policy', () => {
    // Arrange
    const values = { ...createDefaultRestApiValues(), name: ' pets ', description: '  ' };

    // Act
    const input = buildCreateRestApiInput(values);

    // Assert
    expect(input).toEqual({ name: 'pets', endpointType: 'REGIONAL', ipAddressType: 'ipv4' });
  });

  it('should refuse IPv4 for a Private API', () => {
    const values = { ...createDefaultRestApiValues(), name: 'a', endpointType: 'PRIVATE' as const };
    expect(validateCreateRestApi(values).ipAddressType).toMatch(/Dualstack/);
  });
});

describe('buildMethodIntegration', () => {
  it('should turn a bare function name into a Lambda ARN and grant permission', () => {
    // Arrange
    const values = { ...createDefaultMethodValues(), functionValue: 'orders-handler' };

    // Act
    const integration = buildMethodIntegration(values);

    // Assert
    expect(integration).toEqual({
      type: 'lambda',
      functionArn: FUNCTION_ARN,
      proxy: true,
      grantPermission: true,
    });
  });

  it('should build HTTP and mock integrations', () => {
    const defaults = createDefaultMethodValues();
    expect(
      buildMethodIntegration({
        ...defaults,
        integrationType: 'http',
        httpEndpointMethod: 'POST',
        endpointUrl: ' https://example.com/x ',
      }),
    ).toEqual({ type: 'http', method: 'POST', url: 'https://example.com/x', proxy: false });
    expect(buildMethodIntegration({ ...defaults, integrationType: 'mock' })).toEqual({
      type: 'mock',
    });
  });
});

describe('test call helpers', () => {
  it('should find path parameters and mark greedy ones', () => {
    expect(pathParameters('/files/{bucket}/{key+}')).toEqual([
      { name: 'bucket', greedy: false },
      { name: 'key', greedy: true },
    ]);
  });

  it('should encode simple parameters, keep greedy slashes and append the query', () => {
    // Act
    const path = buildTestPath(
      '/files/{bucket}/{key+}',
      { bucket: 'my bucket', key: 'a/b.txt' },
      '?x=1',
    );

    // Assert
    expect(path).toBe('/files/my%20bucket/a/b.txt?x=1');
  });

  it('should parse header lines and skip blank ones', () => {
    expect(parseHeaderLines('x-a: 1\n\nx-b:two:parts')).toEqual({
      headers: { 'x-a': '1', 'x-b': 'two:parts' },
    });
  });

  it('should report a header line without a name', () => {
    expect(parseHeaderLines(':value').error).toBe(
      'Enter each header as name:value on its own line.',
    );
  });

  it('should pretty-print JSON bodies and keep other text', () => {
    expect(formatResponseBody('{"a":1}')).toBe('{\n  "a": 1\n}');
    expect(formatResponseBody('plain')).toBe('plain');
  });

  it('should describe the default timeout like the console', () => {
    expect(formatTimeout(29000)).toBe('Default (29 seconds)');
    expect(formatTimeout(5000)).toBe('5000 ms');
  });
});
