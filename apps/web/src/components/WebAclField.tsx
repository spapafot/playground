import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useId } from 'react';

import { lookupStatusProps } from '../services/ec2/components/network-select-status';
import { wafKeyFromArn, wafPaths } from '../services/waf/waf-paths';
import { useWebAclOptions } from './web-acl-options';

const NO_WEB_ACL: SelectProps.Option = { value: '', label: 'None' };

export interface WebAclFieldProps {
  /** The ARN of the web ACL. It doesn't have to be in the list. */
  value: string | null;
  onChange: (arn: string | null) => void;
  label?: string;
  description?: string;
  errorText?: string;
  /** Offers "None", for a form without a switch of its own. */
  isOptional?: boolean;
}

/** Chooses a regional web ACL for something that AWS WAF can protect. */
export function WebAclField({
  value,
  onChange,
  label = 'Web ACL',
  description,
  errorText,
  isOptional = false,
}: WebAclFieldProps) {
  const controlId = useId();
  const webAcls = useWebAclOptions('REGIONAL');
  const listed = (webAcls.data ?? []).map((webAcl) => ({
    value: webAcl.arn,
    label: webAcl.name,
    description: webAcl.description ?? undefined,
  }));
  const options = isOptional ? [NO_WEB_ACL, ...listed] : listed;
  // One that is in use stays the chosen one, also when the list can't be loaded
  const stored = value ? { value, label: wafKeyFromArn(value)?.name ?? value } : null;
  const selected = options.find((option) => option.value === (value ?? '')) ?? stored;

  return (
    <FormField
      label={label}
      controlId={controlId}
      description={description}
      errorText={errorText}
      constraintText={webAcls.data?.length === 0 ? 'There are no regional web ACLs.' : undefined}
      secondaryControl={
        <SpaceBetween direction="horizontal" size="xs">
          <Button
            formAction="none"
            iconName="refresh"
            ariaLabel="Refresh web ACLs"
            loading={webAcls.isFetching}
            onClick={() => void webAcls.refetch()}
          />
          <Button
            href={wafPaths.createWebAcl}
            target="_blank"
            iconName="external"
            iconAlign="right"
          >
            Create web ACL
          </Button>
        </SpaceBetween>
      }
    >
      <Select
        controlId={controlId}
        options={options}
        selectedOption={selected}
        placeholder="Select a web ACL"
        empty="No web ACLs"
        filteringType="auto"
        filteringPlaceholder="Find web ACLs"
        onChange={({ detail }) => onChange(detail.selectedOption.value || null)}
        {...lookupStatusProps(webAcls, 'Loading web ACLs')}
      />
    </FormField>
  );
}
