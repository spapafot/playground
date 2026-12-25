import { request } from '../../../api/client';
import type { SaveTagsInput } from '../apigateway-types';
import type { ClientCertificate, ClientCertificateDetail } from './client-certificates-types';

const CERTIFICATES_PATH = '/apigateway/client-certificates';

function certificatePath(certificateId: string): string {
  return `${CERTIFICATES_PATH}/${encodeURIComponent(certificateId)}`;
}

export const clientCertificatesApi = {
  list: async (): Promise<ClientCertificate[]> =>
    (await request<{ clientCertificates: ClientCertificate[] }>(CERTIFICATES_PATH))
      .clientCertificates,
  get: async (certificateId: string): Promise<ClientCertificateDetail> =>
    (await request<{ clientCertificate: ClientCertificateDetail }>(certificatePath(certificateId)))
      .clientCertificate,
  generate: async (description: string): Promise<ClientCertificateDetail> =>
    (
      await request<{ clientCertificate: ClientCertificateDetail }>(CERTIFICATES_PATH, {
        method: 'POST',
        body: { description, tags: {} },
      })
    ).clientCertificate,
  updateDescription: async (
    certificateId: string,
    description: string,
  ): Promise<ClientCertificateDetail> =>
    (
      await request<{ clientCertificate: ClientCertificateDetail }>(
        certificatePath(certificateId),
        { method: 'PUT', body: { description } },
      )
    ).clientCertificate,
  remove: (certificateId: string): Promise<void> =>
    request<void>(certificatePath(certificateId), { method: 'DELETE' }),
  setTags: (certificateId: string, input: SaveTagsInput): Promise<void> =>
    request<void>(`${certificatePath(certificateId)}/tags`, { method: 'PUT', body: input }),
};
