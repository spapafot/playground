import { NotFoundState } from '../../components/NotFoundState';
import { acmPaths } from './acm-paths';

export function CertificateNotFound({ certificateId }: { certificateId: string }) {
  return (
    <NotFoundState
      title="Certificate not found"
      message={`The certificate ${certificateId} does not exist or was deleted.`}
      backHref={acmPaths.certificates}
      backText="Back to certificates"
    />
  );
}
