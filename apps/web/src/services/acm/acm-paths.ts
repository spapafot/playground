export const ACM_BASE_PATH = '/acm';

const CERTIFICATES_PATH = `${ACM_BASE_PATH}/certificates`;

export const acmPaths = {
  certificates: CERTIFICATES_PATH,
  requestCertificate: `${CERTIFICATES_PATH}/request`,
  importCertificate: `${CERTIFICATES_PATH}/import`,
  certificatePattern: `${CERTIFICATES_PATH}/:certificateId`,
  certificate: (certificateId: string) =>
    `${CERTIFICATES_PATH}/${encodeURIComponent(certificateId)}`,
  reimportCertificatePattern: `${CERTIFICATES_PATH}/:certificateId/import`,
  reimportCertificate: (certificateId: string) =>
    `${CERTIFICATES_PATH}/${encodeURIComponent(certificateId)}/import`,
};
