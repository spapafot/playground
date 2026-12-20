import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import CopyToClipboard from '@cloudscape-design/components/copy-to-clipboard';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs, { type TabsProps } from '@cloudscape-design/components/tabs';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { CopyableValue } from '../../../components/CopyableValue';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { IamTagsTab } from '../components/IamTagsTab';
import { useTabParam } from '../components/use-tab-param';
import { formatIamDate, formatPolicyDocument } from '../iam-format';
import { isPolicyArn, policyNameFromArn } from '../iam-names';
import { useProtectedReasons } from '../protected-entities/protected-entities';
import { iamPaths } from '../iam-paths';
import { usePolicy, usePolicyVersions, useSetPolicyTags } from '../iam-queries';
import type { PolicyDetail } from '../iam-types';
import { DeletePolicyModal } from './DeletePolicyModal';
import { PolicyEntitiesTab } from './PolicyEntitiesTab';
import { formatVersionLabel, PolicyVersionsTab } from './PolicyVersionsTab';
import { LastAccessedTab } from '../last-accessed/LastAccessedTab';
import {
  type PermissionsView,
  PermissionsViewControl,
  PolicyPermissionsView,
} from '../policy-visual/PolicyPermissionsView';

const POLICY_TAB_IDS = ['permissions', 'entities', 'tags', 'versions', 'last-accessed'];
const DETAIL_COLUMNS = 4;
const PERMISSIONS_DESCRIPTION =
  'Permissions defined in this policy document specify which actions are allowed or denied. To ' +
  'define permissions for an IAM identity (user, user group, or role), attach a policy to it';

interface PolicyProps {
  policy: PolicyDetail;
}

function isCustomerManaged(policy: PolicyDetail): boolean {
  return policy.type === 'Customer managed';
}

function PolicyDetailsContainer({ policy }: PolicyProps) {
  return (
    <Container header={<Header variant="h2">Policy details</Header>}>
      <KeyValuePairs
        columns={DETAIL_COLUMNS}
        items={[
          { label: 'Type', value: policy.type },
          { label: 'Creation time', value: formatIamDate(policy.createDate) },
          { label: 'Edited time', value: formatIamDate(policy.updateDate) },
          { label: 'ARN', value: <CopyableValue label="ARN" value={policy.arn} /> },
        ]}
      />
    </Container>
  );
}

function PermissionsTab({ policy }: PolicyProps) {
  const navigate = useNavigate();
  const lockedReason = useProtectedReasons().policy(policy.arn);
  const documentText = formatPolicyDocument(policy.document);
  const [view, setView] = useState<PermissionsView>('summary');

  return (
    <Container
      header={
        <Header
          variant="h2"
          info={<InfoLink topic="Permissions defined in this policy" />}
          description={PERMISSIONS_DESCRIPTION}
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <CopyToClipboard
                variant="button"
                textToCopy={documentText}
                copyButtonText="Copy"
                copySuccessText="Policy JSON copied"
                copyErrorText="Failed to copy the policy JSON"
              />
              {isCustomerManaged(policy) && (
                <Button
                  ariaLabel="Edit policy permissions"
                  disabled={lockedReason !== undefined}
                  disabledReason={lockedReason}
                  onClick={() => navigate(iamPaths.editPolicy(policy.arn))}
                >
                  Edit
                </Button>
              )}
              <PermissionsViewControl view={view} onChange={setView} />
            </SpaceBetween>
          }
        >
          Permissions defined in this policy
        </Header>
      }
    >
      <PolicyPermissionsView
        view={view}
        document={policy.document}
        jsonLabel={`Policy JSON (${formatVersionLabel(policy.defaultVersionId)})`}
      />
    </Container>
  );
}

function TagsTab({ policy }: PolicyProps) {
  const setPolicyTags = useSetPolicyTags(policy.arn);
  return <IamTagsTab tags={policy.tags} saveTags={setPolicyTags} />;
}

function PolicyTabs({ policy }: PolicyProps) {
  const [activeTabId, setActiveTabId] = useTabParam(POLICY_TAB_IDS);
  const versions = usePolicyVersions(policy.arn);
  const versionCount = versions.data ? ` (${versions.data.length})` : '';
  const tabs: TabsProps.Tab[] = [
    { id: 'permissions', label: 'Permissions', content: <PermissionsTab policy={policy} /> },
    { id: 'entities', label: 'Entities attached', content: <PolicyEntitiesTab policy={policy} /> },
  ];
  // AWS managed policies have no tags of their own in the emulator
  if (isCustomerManaged(policy)) {
    tabs.push({ id: 'tags', label: 'Tags', content: <TagsTab policy={policy} /> });
  }
  tabs.push({
    id: 'versions',
    label: `Policy versions${versionCount}`,
    content: <PolicyVersionsTab policy={policy} />,
  });
  tabs.push({
    id: 'last-accessed',
    label: 'Last Accessed',
    content: <LastAccessedTab arn={policy.arn} entity="policy" />,
  });

  return (
    <Tabs
      ariaLabel="Policy settings"
      tabs={tabs}
      activeTabId={activeTabId}
      onChange={({ detail }) => setActiveTabId(detail.activeTabId)}
    />
  );
}

export function PolicyDetailPage() {
  const { arn: policyArn = '' } = useParams();
  const navigate = useNavigate();
  const { data: policy, error, isPending, refetch } = usePolicy(policyArn);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const policyName = policyNameFromArn(policyArn);
  const lockedReason = useProtectedReasons().policy(policyArn);

  if (isNotFound(error) || !isPolicyArn(policyArn)) {
    return (
      <NotFoundState
        title="Policy not found"
        message={`The policy ${policyArn} does not exist.`}
        backHref={iamPaths.policies}
        backText="Go to Policies"
      />
    );
  }

  const actions = policy && isCustomerManaged(policy) && (
    <SpaceBetween direction="horizontal" size="xs">
      <Button
        ariaLabel="Edit policy permissions"
        disabled={lockedReason !== undefined}
        disabledReason={lockedReason}
        onClick={() => navigate(iamPaths.editPolicy(policyArn))}
      >
        Edit
      </Button>
      <Button
        disabled={lockedReason !== undefined}
        disabledReason={lockedReason}
        onClick={() => setIsDeleteModalOpen(true)}
      >
        Delete
      </Button>
    </SpaceBetween>
  );

  return (
    <ContentLayout
      header={
        <Header variant="h1" info={<InfoLink topic={policyName} />} actions={actions}>
          {policyName}
        </Header>
      }
    >
      <SpaceBetween size="l">
        {error && (
          <ResourceErrorAlert error={error} resourceLabel="policy" onRetry={() => void refetch()} />
        )}
        {isPending && <LoadingState text="Loading policy" />}
        {policy && <PolicyDetailsContainer policy={policy} />}
        {policy && <PolicyTabs policy={policy} />}
      </SpaceBetween>
      {isDeleteModalOpen && (
        <DeletePolicyModal
          policy={{ policyName, arn: policyArn }}
          onDismiss={() => setIsDeleteModalOpen(false)}
          onDeleted={() => navigate(iamPaths.policies)}
        />
      )}
    </ContentLayout>
  );
}
