import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import { useParams } from 'react-router-dom';

import { NotFoundState } from '../../../components/NotFoundState';

interface LightsailNotFoundProps {
  /** For example "Instance not found". */
  title: string;
  message: string;
  backHref: string;
  backText: string;
  /** The page's h1; defaults to the resource name from the route's :name. */
  heading?: string;
}

/** A resource page whose resource does not exist: its h1, then the not-found alert. */
export function LightsailNotFound({ heading, ...notFound }: LightsailNotFoundProps) {
  const { name } = useParams();
  return (
    <ContentLayout header={<Header variant="h1">{heading ?? name ?? ''}</Header>}>
      <NotFoundState {...notFound} />
    </ContentLayout>
  );
}
