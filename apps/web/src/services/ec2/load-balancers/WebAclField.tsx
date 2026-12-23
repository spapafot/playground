import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { lookupStatusProps } from '../components/network-select-status';
import { useWebAcls } from './load-balancers-queries';

const CONTROL_ID = 'load-balancer-web-acl';

interface WebAclFieldProps {
  /** The ARN of the chosen web ACL. */
  value: string | null;
  onChange: (arn: string) => void;
  errorText?: string;
}

/** Playground has no AWS WAF pages, so the field says where a web ACL comes from. */
export function WebAclField({ value, onChange, errorText }: WebAclFieldProps) {
  const webAcls = useWebAcls();
  const options = (webAcls.data ?? []).map((webAcl) => ({
    value: webAcl.arn,
    label: webAcl.name,
    description: webAcl.description ?? undefined,
  }));
  return (
    <SpaceBetween size="xs">
      <FormField
        label="Web ACL"
        controlId={CONTROL_ID}
        description="The web ACL checks each request before the load balancer routes it."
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
          controlId={CONTROL_ID}
          options={options}
          selectedOption={options.find((option) => option.value === value) ?? null}
          placeholder="Select a web ACL"
          empty="No web ACLs"
          filteringType="auto"
          filteringPlaceholder="Find web ACLs"
          onChange={({ detail }) =>
            detail.selectedOption.value && onChange(detail.selectedOption.value)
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
