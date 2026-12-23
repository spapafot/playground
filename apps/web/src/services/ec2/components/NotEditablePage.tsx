import Alert from '@cloudscape-design/components/alert';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { RouterLink } from '../../../components/RouterLink';

interface NotEditablePageProps {
  /** The title of the form page, for example "Edit rule". */
  title: string;
  /** For example "This rule can't be edited here". */
  header: string;
  reason: string;
  backHref: string;
  backText: string;
}

/** In place of a form that would lose settings of the resource, because it cannot show them. */
export function NotEditablePage({
  title,
  header,
  reason,
  backHref,
  backText,
}: NotEditablePageProps) {
  return (
    <SpaceBetween size="l">
      <Header variant="h1">{title}</Header>
      <Alert type="info" header={header}>
        {reason} <RouterLink href={backHref}>{backText}</RouterLink>
      </Alert>
    </SpaceBetween>
  );
}
