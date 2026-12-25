import { InfoLink } from '../../../components/InfoLink';
import { RecommendationsTable } from './RecommendationsTable';

const DESCRIPTION =
  'The list of recommendations which include best practices for resource configuration, threshold-based insights when collecting detailed per-query and database counter metrics with retention longer than 7 days, and anomalous DB load detection when DevOps Guru for RDS is turned on.';

/** The recommendations for every database (captured, empty). */
export function RecommendationsPage() {
  return (
    <RecommendationsTable
      headingTag="h1"
      info={<InfoLink topic="Recommendations" />}
      description={DESCRIPTION}
    />
  );
}
