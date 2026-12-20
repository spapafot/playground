import {
  APIGatewayClient,
  GenerateClientCertificateCommand,
  GetClientCertificatesCommand,
  UpdateClientCertificateCommand,
} from '@aws-sdk/client-api-gateway';
import { mockClient } from 'aws-sdk-client-mock';
import { Hono } from 'hono';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestApigatewayContext } from '../apigateway-test-context.js';
import { createClientCertificatesService } from './client-certificates-service.js';
import { createClientCertificateRoutes } from './routes.js';

const restMock = mockClient(APIGatewayClient);
const service = createClientCertificatesService(createTestApigatewayContext());
const routes = new Hono().route('/client-certificates', createClientCertificateRoutes(service));
const PEM = '-----BEGIN CERTIFICATE-----\nMIIB\n-----END CERTIFICATE-----';

function send(method: string, path: string, body: unknown): Promise<Response> {
  return Promise.resolve(
    routes.request(path, {
      method,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
  );
}

beforeEach(() => restMock.reset());

describe('client certificates', () => {
  it('should list certificates newest first without their PEM', async () => {
    // Arrange
    restMock.on(GetClientCertificatesCommand).resolves({
      items: [
        {
          clientCertificateId: 'old',
          createdDate: new Date('2026-12-01T00:00:00Z'),
          pemEncodedCertificate: PEM,
        },
        {
          clientCertificateId: 'new',
          createdDate: new Date('2026-12-19T00:00:00Z'),
          pemEncodedCertificate: PEM,
        },
      ],
    });

    // Act
    const certificates = await service.listClientCertificates();

    // Assert
    expect(certificates.map((certificate) => certificate.id)).toEqual(['new', 'old']);
    expect(certificates[0]).not.toHaveProperty('pemEncodedCertificate');
  });

  it('should generate a certificate and leave an empty description out', async () => {
    // Arrange
    restMock
      .on(GenerateClientCertificateCommand)
      .resolves({ clientCertificateId: 'c1', pemEncodedCertificate: PEM });

    // Act
    const response = await send('POST', '/client-certificates', { description: '', tags: {} });

    // Assert
    expect(response.status).toBe(201);
    expect(restMock.commandCalls(GenerateClientCertificateCommand)[0]?.args[0].input).toEqual({
      description: undefined,
      tags: undefined,
    });
    const body = (await response.json()) as {
      clientCertificate: { pemEncodedCertificate: string };
    };
    expect(body.clientCertificate.pemEncodedCertificate).toBe(PEM);
  });

  it('should clear the description with an empty value', async () => {
    // Arrange
    restMock.on(UpdateClientCertificateCommand).resolves({ clientCertificateId: 'c1' });

    // Act
    const response = await send('PUT', '/client-certificates/c1', { description: '' });

    // Assert
    expect(response.status).toBe(200);
    expect(restMock.commandCalls(UpdateClientCertificateCommand)[0]?.args[0].input).toEqual({
      clientCertificateId: 'c1',
      patchOperations: [{ op: 'replace', path: '/description', value: '' }],
    });
  });
});
