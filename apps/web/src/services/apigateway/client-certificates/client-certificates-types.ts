export interface ClientCertificate {
  id: string;
  description: string | null;
  createdDate: string | null;
  expirationDate: string | null;
  tags: Record<string, string>;
}

export interface ClientCertificateDetail extends ClientCertificate {
  pemEncodedCertificate: string | null;
}
