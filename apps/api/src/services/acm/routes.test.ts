import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createTestDomainCertificate,
  type TestDomainCertificate,
} from '../apigateway/domain-names/test-domain-certificate.js';
import type { AcmService } from './acm-service.js';
import type { DnsRecordsService } from './dns-records-service.js';
import { createAcmRoutes } from './routes.js';

const CREATED = { arn: 'arn:aws:acm:us-east-1:000000000000:certificate/abc', id: 'abc' };

function createStubService() {
  return {
    listCertificates: vi.fn(async () => []),
    countCertificates: vi.fn(async () => 0),
    getCertificate: vi.fn(async () => ({ id: 'abc' })),
    requestCertificate: vi.fn(async () => CREATED),
    importCertificate: vi.fn(async () => CREATED),
    reimportCertificate: vi.fn(async () => undefined),
    deleteCertificate: vi.fn(async () => undefined),
    setTags: vi.fn(async () => undefined),
  };
}

const dnsRecords = {
  listDomains: vi.fn(async () => []),
  createRecords: vi.fn(async () => [{ id: 'Z1', name: 'example.net' }]),
};

let service: ReturnType<typeof createStubService>;
let routes: ReturnType<typeof createAcmRoutes>;
let first: TestDomainCertificate;
let second: TestDomainCertificate;

function json(method: string, body: unknown): RequestInit {
  return { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
}

/** Keeps the first lines and the end, so that every BEGIN line still has its END line. */
function withoutMiddleLines(pem: string): string {
  const lines = pem.split('\n');
  return [...lines.slice(0, 5), ...lines.slice(-2)].join('\n');
}

async function errorMessage(response: Response): Promise<string> {
  return ((await response.json()) as { error: { message: string } }).error.message;
}

beforeAll(() => {
  first = createTestDomainCertificate('first.example.net');
  second = createTestDomainCertificate('second.example.net');
});

beforeEach(() => {
  service = createStubService();
  vi.clearAllMocks();
  routes = createAcmRoutes(
    service as unknown as AcmService,
    dnsRecords as unknown as DnsRecordsService,
  );
});

describe('Certificate Manager routes', () => {
  describe('POST /certificates', () => {
    const validRequest = {
      domainNames: ['example.net', '*.example.net'],
      keyAlgorithm: 'RSA_2048',
      allowsExport: false,
    };

    it('should request the certificate and answer 201', async () => {
      // Act
      const response = await routes.request('/certificates', json('POST', validRequest));

      // Assert
      expect(response.status).toBe(201);
      expect(await response.json()).toEqual({ certificate: CREATED });
      expect(service.requestCertificate).toHaveBeenCalledWith(validRequest);
    });

    it.each([
      ['no name', []],
      ['a name without a dot', ['localhost']],
      ['a name with a scheme', ['https://example.net']],
      ['a wildcard in the middle', ['www.*.example.net']],
      ['a common name of more than 64 characters', [`${'a'.repeat(60)}.example.net`]],
      ['more than 100 names', Array.from({ length: 101 }, (_, index) => `n${index}.example.net`)],
    ])('should refuse %s', async (_case, domainNames) => {
      // Act
      const response = await routes.request(
        '/certificates',
        json('POST', { ...validRequest, domainNames }),
      );

      // Assert
      expect(response.status).toBe(400);
      expect(service.requestCertificate).not.toHaveBeenCalled();
    });

    it('should accept a long name after the first one', async () => {
      // Act
      const response = await routes.request(
        '/certificates',
        json('POST', {
          ...validRequest,
          domainNames: ['example.net', `${'a'.repeat(60)}.example.net`],
        }),
      );

      // Assert
      expect(response.status).toBe(201);
    });

    it('should refuse a reserved tag key', async () => {
      // Act
      const response = await routes.request(
        '/certificates',
        json('POST', { ...validRequest, tags: { 'aws:owner': 'x' } }),
      );

      // Assert
      expect(response.status).toBe(400);
    });
  });

  describe('POST /certificates/import', () => {
    it('should pass on the re-encoded PEM texts and not answer the private key', async () => {
      // Act
      const response = await routes.request(
        '/certificates/import',
        json('POST', {
          certificateBody: `\n${first.certificate}\n\n`,
          privateKey: first.privateKey,
          certificateChain: second.certificate,
          tags: { team: 'web' },
        }),
      );

      // Assert
      expect(response.status).toBe(201);
      expect(await response.text()).not.toContain('PRIVATE KEY');
      expect(service.importCertificate).toHaveBeenCalledWith({
        certificateBody: first.certificate,
        privateKey: first.privateKey,
        certificateChain: second.certificate,
        tags: { team: 'web' },
      });
    });

    it('should name each broken field without repeating what was typed', async () => {
      // Act
      const response = await routes.request(
        '/certificates/import',
        json('POST', {
          certificateBody: first.certificate,
          privateKey: 'my-secret-key',
          certificateChain: 'not a chain',
        }),
      );

      // Assert
      const message = await errorMessage(response);
      expect(message).toContain('privateKey: Enter one unencrypted PEM private key');
      expect(message).toContain('certificateChain: Enter only PEM-encoded');
      expect(message).not.toContain('my-secret-key');
      expect(service.importCertificate).not.toHaveBeenCalled();
    });

    it('should refuse the key of another certificate', async () => {
      // Act
      const response = await routes.request(
        '/certificates/import',
        json('POST', { certificateBody: first.certificate, privateKey: second.privateKey }),
      );

      // Assert
      expect(response.status).toBe(400);
      expect(await errorMessage(response)).toBe(
        'privateKey: The private key does not belong to the certificate.',
      );
      expect(service.importCertificate).not.toHaveBeenCalled();
    });
  });

  // A cut PEM stops the emulator, so no field of either route may let one through
  describe.each([
    { route: 'import', method: 'POST', path: '/certificates/import' },
    { route: 'reimport', method: 'PUT', path: '/certificates/abc/import' },
  ])('cut PEM texts of the $route', ({ method, path }) => {
    it.each(['certificateBody', 'privateKey', 'certificateChain'] as const)(
      'should refuse a cut %s before it reaches the emulator',
      async (field) => {
        // Arrange
        const material = {
          certificateBody: first.certificate,
          privateKey: first.privateKey,
          certificateChain: second.certificate + first.certificate,
        };

        // Act
        const response = await routes.request(
          path,
          json(method, { ...material, [field]: withoutMiddleLines(material[field]) }),
        );

        // Assert
        expect(response.status).toBe(400);
        expect(await errorMessage(response)).toMatch(new RegExp(`^${field}: Enter`));
        expect(service.importCertificate).not.toHaveBeenCalled();
        expect(service.reimportCertificate).not.toHaveBeenCalled();
      },
    );
  });

  describe('PUT /certificates/:certificateId/import', () => {
    it('should replace the certificate and drop tags, which ACM refuses here', async () => {
      // Act
      const response = await routes.request(
        '/certificates/abc/import',
        json('PUT', {
          certificateBody: first.certificate,
          privateKey: first.privateKey,
          tags: { team: 'web' },
        }),
      );

      // Assert
      expect(response.status).toBe(204);
      expect(service.reimportCertificate).toHaveBeenCalledWith('abc', {
        certificateBody: first.certificate,
        privateKey: first.privateKey,
      });
    });

    it('should refuse the key of another certificate', async () => {
      // Act
      const response = await routes.request(
        '/certificates/abc/import',
        json('PUT', { certificateBody: first.certificate, privateKey: second.privateKey }),
      );

      // Assert
      expect(response.status).toBe(400);
      expect(service.reimportCertificate).not.toHaveBeenCalled();
    });
  });

  describe('one certificate', () => {
    it('should answer it under a singular key', async () => {
      // Act
      const response = await routes.request('/certificates/abc');

      // Assert
      expect(await response.json()).toEqual({ certificate: { id: 'abc' } });
      expect(service.getCertificate).toHaveBeenCalledWith('abc');
    });

    it('should save its tags with those the form was opened with', async () => {
      // Arrange
      const change = { tags: { team: 'web' }, loaded: { team: 'api', 'aws:owner': 'x' } };

      // Act
      const response = await routes.request('/certificates/abc/tags', json('PUT', change));

      // Assert
      expect(response.status).toBe(204);
      expect(service.setTags).toHaveBeenCalledWith('abc', change);
    });

    it('should delete it', async () => {
      // Act
      const response = await routes.request('/certificates/abc', { method: 'DELETE' });

      // Assert
      expect(response.status).toBe(204);
      expect(service.deleteCertificate).toHaveBeenCalledWith('abc');
    });
  });

  describe('POST /certificates/:certificateId/dns-records', () => {
    it('should create the records of the chosen domains and answer their hosted zones', async () => {
      // Act
      const response = await routes.request(
        '/certificates/abc/dns-records',
        json('POST', { domainNames: ['www.example.net'] }),
      );

      // Assert
      expect(response.status).toBe(201);
      expect(await response.json()).toEqual({ hostedZones: [{ id: 'Z1', name: 'example.net' }] });
      expect(dnsRecords.createRecords).toHaveBeenCalledWith('abc', ['www.example.net']);
    });

    it('should refuse a request without a domain', async () => {
      // Act
      const response = await routes.request(
        '/certificates/abc/dns-records',
        json('POST', { domainNames: [] }),
      );

      // Assert
      expect(response.status).toBe(400);
      expect(dnsRecords.createRecords).not.toHaveBeenCalled();
    });
  });
});
