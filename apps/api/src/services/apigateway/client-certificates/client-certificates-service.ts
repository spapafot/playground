import {
  type ClientCertificate as ClientCertificateShape,
  DeleteClientCertificateCommand,
  GenerateClientCertificateCommand,
  GetClientCertificateCommand,
  paginateGetClientCertificates,
  UpdateClientCertificateCommand,
} from '@aws-sdk/client-api-gateway';
import type { ApigatewayContext } from '../apigateway-context.js';
import { restResourceArn, setRestResourceTags } from '../rest-resource-tags.js';

/** A certificate API Gateway presents to HTTP backends, so they can check calls come from it. */
export interface ClientCertificate {
  id: string;
  description: string | null;
  createdDate: string | null;
  expirationDate: string | null;
  tags: Record<string, string>;
}

export interface ClientCertificateDetail extends ClientCertificate {
  /** The public certificate that backends trust; the private key stays in API Gateway. */
  pemEncodedCertificate: string | null;
}

export function toClientCertificate(certificate: ClientCertificateShape): ClientCertificate {
  return {
    id: certificate.clientCertificateId ?? '',
    description: certificate.description || null,
    createdDate: certificate.createdDate?.toISOString() ?? null,
    expirationDate: certificate.expirationDate?.toISOString() ?? null,
    tags: certificate.tags ?? {},
  };
}

function toDetail(certificate: ClientCertificateShape): ClientCertificateDetail {
  return {
    ...toClientCertificate(certificate),
    pemEncodedCertificate: certificate.pemEncodedCertificate ?? null,
  };
}

export function createClientCertificatesService(context: ApigatewayContext) {
  async function listClientCertificates(): Promise<ClientCertificate[]> {
    const certificates: ClientCertificate[] = [];
    for await (const page of paginateGetClientCertificates({ client: context.rest() }, {})) {
      certificates.push(...(page.items ?? []).map(toClientCertificate));
    }
    // Newest first, as certificates have no name
    return certificates.sort((left, right) =>
      (right.createdDate ?? '').localeCompare(left.createdDate ?? ''),
    );
  }

  async function getClientCertificate(certificateId: string): Promise<ClientCertificateDetail> {
    return toDetail(
      await context
        .rest()
        .send(new GetClientCertificateCommand({ clientCertificateId: certificateId })),
    );
  }

  async function generateClientCertificate(input: {
    description: string;
    tags: Record<string, string>;
  }): Promise<ClientCertificateDetail> {
    return toDetail(
      await context.rest().send(
        new GenerateClientCertificateCommand({
          description: input.description || undefined,
          tags: Object.keys(input.tags).length > 0 ? input.tags : undefined,
        }),
      ),
    );
  }

  async function updateDescription(
    certificateId: string,
    description: string,
  ): Promise<ClientCertificateDetail> {
    return toDetail(
      await context.rest().send(
        new UpdateClientCertificateCommand({
          clientCertificateId: certificateId,
          patchOperations: [{ op: 'replace', path: '/description', value: description }],
        }),
      ),
    );
  }

  async function deleteClientCertificate(certificateId: string): Promise<void> {
    await context
      .rest()
      .send(new DeleteClientCertificateCommand({ clientCertificateId: certificateId }));
  }

  async function setTags(
    certificateId: string,
    tags: Record<string, string>,
    loaded?: Record<string, string>,
  ): Promise<void> {
    await setRestResourceTags(
      context.rest(),
      restResourceArn(context.region, `/clientcertificates/${certificateId}`),
      tags,
      loaded,
    );
  }

  return {
    listClientCertificates,
    getClientCertificate,
    generateClientCertificate,
    updateDescription,
    deleteClientCertificate,
    setTags,
  };
}

export type ClientCertificatesService = ReturnType<typeof createClientCertificatesService>;
