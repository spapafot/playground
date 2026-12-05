import Alert from '@cloudscape-design/components/alert';

import { RouterLink } from './RouterLink';

interface NotFoundStateProps {
  /** For example "Bucket not found". */
  title: string;
  message: string;
  backHref: string;
  backText: string;
}

export function NotFoundState({ title, message, backHref, backText }: NotFoundStateProps) {
  return (
    <Alert type="warning" header={title}>
      {message} <RouterLink href={backHref}>{backText}</RouterLink>
    </Alert>
  );
}
