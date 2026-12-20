export function validateRestDefinition(definition: string): string | undefined {
  return definition.trim() === '' ? 'Enter an OpenAPI definition.' : undefined;
}

/** The emulator imports HTTP APIs from JSON only: YAML answers 400. */
export function validateHttpDefinition(definition: string): string | undefined {
  if (definition.trim() === '') return 'Enter an OpenAPI 3 definition.';
  try {
    JSON.parse(definition);
    return undefined;
  } catch {
    return 'Enter the definition as JSON. The emulator cannot import YAML for HTTP APIs.';
  }
}

function mockIntegration(responseBody: unknown, statusCode = '200') {
  return {
    type: 'mock',
    requestTemplates: { 'application/json': `{"statusCode": ${statusCode}}` },
    responses: {
      default: {
        statusCode,
        responseTemplates: { 'application/json': JSON.stringify(responseBody) },
      },
    },
  };
}

/**
 * Playground's own example REST API. Its methods use mock integrations, so the example answers
 * calls without any backend.
 */
export const EXAMPLE_REST_API_DEFINITION = JSON.stringify(
  {
    openapi: '3.0.1',
    info: {
      title: 'Pets example',
      description: 'An example REST API whose methods answer from mock integrations.',
      version: '1.0',
    },
    paths: {
      '/pets': {
        get: {
          summary: 'List the pets',
          responses: { 200: { description: 'The pets' } },
          'x-amazon-apigateway-integration': mockIntegration([
            { id: 1, type: 'dog', price: 249.99 },
            { id: 2, type: 'cat', price: 124.99 },
          ]),
        },
        post: {
          summary: 'Add a pet',
          responses: { 201: { description: 'The new pet' } },
          'x-amazon-apigateway-integration': mockIntegration({ id: 3, added: true }, '201'),
        },
      },
      '/pets/{petId}': {
        get: {
          summary: 'Show one pet',
          parameters: [{ name: 'petId', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { 200: { description: 'The pet' } },
          'x-amazon-apigateway-integration': mockIntegration({ id: 1, type: 'dog', price: 249.99 }),
        },
      },
    },
  },
  null,
  2,
);
