import ExpandableSection from '@cloudscape-design/components/expandable-section';

import { JsonBlock } from '../../../../components/JsonBlock';

/** What the API gives a default role, see DEFAULT_ROLE_POLICY there. */
const DEFAULT_ROLE_POLICY = JSON.stringify(
  {
    Version: '2012-10-17',
    Statement: [
      { Effect: 'Allow', Action: ['cognito-identity:GetCredentialsForIdentity'], Resource: ['*'] },
    ],
  },
  null,
  2,
);

/** The footer of a role's container. `roleLabel` tells the two of a page apart. */
export function PolicyDocument({ roleLabel }: { roleLabel: string }) {
  return (
    <ExpandableSection
      variant="footer"
      headerText="View policy document"
      headerDescription="View the policy document that Amazon Cognito has generated."
      headerAriaLabel={`View policy document: ${roleLabel}`}
    >
      <JsonBlock text={DEFAULT_ROLE_POLICY} label={`${roleLabel} policy document`} />
    </ExpandableSection>
  );
}
