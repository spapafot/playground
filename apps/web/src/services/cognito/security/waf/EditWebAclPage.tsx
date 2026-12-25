import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { lookupStatusProps } from '../../../ec2/components/network-select-status';
import { OpenedPoolSettings } from '../../authentication/components/PoolSettingsContent';
import { SettingsForm } from '../../authentication/components/SettingsForm';
import { useSettingsSave } from '../../authentication/components/use-settings-save';
import { cognitoPaths } from '../../cognito-paths';
import type { UserPoolDetail } from '../../cognito-types';
import { EditFormLoader } from '../../EditFormLoader';
import { securityApi } from '../security-api';
import { useWebAcl, useWebAcls } from '../security-queries';
import type { WebAclSummary } from '../security-types';

type WebAclChoice = Pick<WebAclSummary, 'arn' | 'name'>;

interface WebAclFieldProps {
  value: WebAclChoice | null;
  errorText?: string;
  onChange: (webAcl: WebAclChoice) => void;
}

/** Playground has no AWS WAF pages, so the field says where a web ACL comes from. */
function WebAclField({ value, errorText, onChange }: WebAclFieldProps) {
  const webAcls = useWebAcls();
  const options = (webAcls.data ?? []).map(({ arn, name, description }) => ({
    value: arn,
    label: name,
    description: description ?? undefined,
  }));
  return (
    <SpaceBetween size="xs">
      <FormField
        label="AWS WAF web ACL"
        errorText={errorText}
        secondaryControl={
          <Button
            formAction="none"
            iconName="refresh"
            ariaLabel="Refresh web ACLs"
            loading={webAcls.isFetching}
            onClick={() => void webAcls.refetch()}
          />
        }
      >
        <Select
          options={options}
          selectedOption={value && { value: value.arn, label: value.name }}
          placeholder="Choose a web ACL"
          empty="No web ACLs"
          filteringType="auto"
          filteringPlaceholder="Find web ACLs"
          onChange={({ detail: { selectedOption } }) =>
            onChange({ arn: selectedOption.value ?? '', name: selectedOption.label ?? '' })
          }
          {...lookupStatusProps(webAcls, 'Loading web ACLs')}
        />
      </FormField>
      {webAcls.data?.length === 0 && (
        <Box color="text-body-secondary">
          There are no regional web ACLs. Create one with an AWS SDK or the AWS CLI (
          <Box variant="code">aws wafv2 create-web-acl --scope REGIONAL</Box>), then refresh this
          list. Playground has no AWS WAF pages.
        </Box>
      )}
    </SpaceBetween>
  );
}

function WebAclForm({ pool, webAcl }: { pool: UserPoolDetail; webAcl: WebAclSummary | null }) {
  const [isActive, setIsActive] = useState(webAcl !== null);
  const [chosen, setChosen] = useState<WebAclChoice | null>(webAcl);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const returnPath = cognitoPaths.section(pool.id, 'awsWaf');
  const { submit, isSaving, failure } = useSettingsSave(securityApi.setWebAcl, {
    poolId: pool.id,
    returnPath,
    successMessage: `AWS WAF settings for user pool ${pool.name} updated.`,
    failureHeader: 'Failed to update the AWS WAF settings',
  });
  const error = isActive && !chosen ? 'Choose a web ACL.' : undefined;

  function onSubmit(): void {
    setHasSubmitted(true);
    if (error) return;
    const edited = isActive ? chosen : null;
    submit(edited?.arn === webAcl?.arn ? undefined : (edited?.arn ?? null));
  }

  return (
    <SettingsForm
      title="Edit AWS WAF"
      cancelPath={returnPath}
      isSubmitting={isSaving}
      failure={failure}
      onSubmit={onSubmit}
    >
      <Container
        header={
          <Header
            variant="h2"
            description="Use AWS WAF web ACLs to monitor requests to your user pool."
          >
            WAF settings
          </Header>
        }
      >
        <SpaceBetween size="l">
          <Checkbox
            checked={isActive}
            description="The web ACL allows, blocks or counts the requests to the user pool API and to the managed login pages."
            onChange={({ detail }) => setIsActive(detail.checked)}
          >
            Use AWS WAF with your user pool
          </Checkbox>
          {isActive && (
            <WebAclField
              value={chosen}
              errorText={hasSubmitted ? error : undefined}
              onChange={setChosen}
            />
          )}
        </SpaceBetween>
      </Container>
    </SettingsForm>
  );
}

/** Built without a capture. */
export function EditWebAclPage() {
  const { poolId = '' } = useParams();
  const webAcl = useWebAcl(poolId);
  return (
    <OpenedPoolSettings poolId={poolId}>
      {(pool) => (
        <EditFormLoader query={webAcl} resourceLabel="web ACL">
          {(openedWebAcl) => <WebAclForm pool={pool} webAcl={openedWebAcl} />}
        </EditFormLoader>
      )}
    </OpenedPoolSettings>
  );
}
