import { NotFoundState } from '../../../components/NotFoundState';
import { apigatewayPaths } from '../apigateway-paths';

export function UsagePlanNotFound({ usagePlanId }: { usagePlanId: string }) {
  return (
    <NotFoundState
      title="Usage plan not found"
      message={`The usage plan ${usagePlanId} does not exist or was deleted.`}
      backHref={apigatewayPaths.usagePlans}
      backText="Back to usage plans"
    />
  );
}
