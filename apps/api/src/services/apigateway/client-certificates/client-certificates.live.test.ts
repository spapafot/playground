import { expect, it } from 'vitest';
import { describeLive, uniqueName } from '../../../test/live-emulator.js';
import {
  app,
  expectStatus,
  LIVE_NAME_PREFIX,
  readJson,
  sendJson,
} from '../apigateway-live-helpers.js';
import type { RestApiDetail } from '../rest-apis/rest-api-mappers.js';
import type { RestStageDetail } from '../rest-stages/rest-stage-mappers.js';
import type { ClientCertificateDetail } from './client-certificates-service.js';

const STAGE = 'live';

describeLive('REST client certificates against the emulator', () => {
  it('should attach a certificate to a stage and refuse to delete it while in use', async () => {
    // Arrange
    const { restApi } = await readJson<{ restApi: RestApiDetail }>(
      await sendJson('/api/apigateway/rest-apis', 'POST', {
        name: uniqueName(LIVE_NAME_PREFIX),
        endpointType: 'REGIONAL',
        ipAddressType: 'ipv4',
      }),
      201,
    );
    const apiPath = `/api/apigateway/rest-apis/${restApi.id}`;
    const { clientCertificate } = await readJson<{ clientCertificate: ClientCertificateDetail }>(
      await sendJson('/api/apigateway/client-certificates', 'POST', {
        description: 'Live test',
        tags: { team: 'web' },
      }),
      201,
    );
    const certificatePath = `/api/apigateway/client-certificates/${clientCertificate.id}`;
    try {
      await expectStatus(
        await sendJson(`${apiPath}/resources/${restApi.rootResourceId ?? ''}/methods`, 'POST', {
          httpMethod: 'GET',
          integration: { type: 'mock' },
        }),
        201,
      );
      await expectStatus(
        await sendJson(`${apiPath}/deployments`, 'POST', { stageName: STAGE, description: '' }),
        201,
      );
      const { stage } = await readJson<{ stage: RestStageDetail }>(
        await app.request(`${apiPath}/stages/${STAGE}`),
        200,
      );

      // Act
      const { stage: updated } = await readJson<{ stage: RestStageDetail }>(
        await sendJson(`${apiPath}/stages/${STAGE}/settings`, 'PUT', {
          description: '',
          tracingEnabled: stage.tracingEnabled,
          clientCertificateId: clientCertificate.id,
          logging: { level: 'OFF', dataTrace: false, detailedMetrics: false },
          throttling: { enabled: false, rateLimit: 0, burstLimit: 0 },
          accessLog: null,
        }),
        200,
      );
      const deleteInUse = await app.request(certificatePath, { method: 'DELETE' });

      // Assert
      expect(clientCertificate.pemEncodedCertificate).toContain('BEGIN CERTIFICATE');
      expect(clientCertificate.tags).toEqual({ team: 'web' });
      expect(updated.clientCertificateId).toBe(clientCertificate.id);
      // API Gateway answers BadRequestException with the stage that uses it
      expect(deleteInUse.status).toBe(400);
    } finally {
      await app.request(apiPath, { method: 'DELETE' });
      await app.request(certificatePath, { method: 'DELETE' });
    }
  });
});
