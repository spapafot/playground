import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Link from '@cloudscape-design/components/link';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';

import { InfoLink } from '../../../components/InfoLink';
import { useWebAclOptions } from '../../../components/web-acl-options';
import { wafPaths } from '../../waf/waf-paths';
import { WEB_ACL_LABEL, type WebAclErrors, webAclName, type WebAclValues } from './web-acl-form';

const ENABLED = 'enabled';
const DISABLED = 'disabled';
const NEW = 'new';
const EXISTING = 'existing';

interface WebAclFieldsProps {
  values: WebAclValues;
  errors: WebAclErrors;
  onChange: (changes: Partial<WebAclValues>) => void;
}

function RecommendedFields({ values, onChange }: Omit<WebAclFieldsProps, 'errors'>) {
  return (
    <SpaceBetween size="l">
      <ExpandableSection headerText="Included security protections" defaultExpanded>
        <Box variant="div">
          <ul>
            <li>Protect against the most common vulnerabilities found in web applications.</li>
            <li>Protect against malicious actors discovering application vulnerabilities.</li>
            <li>
              Block IP addresses from potential threats based on Amazon internal threat
              intelligence.
            </li>
          </ul>
        </Box>
        <Box variant="small" color="text-body-secondary">
          One rule only counts here: Host_localhost_HEADER would block every request to 127.0.0.1,
          where the distributions of the emulator answer. The list of IP addresses from Amazon
          threat intelligence blocks nothing in the emulator.
        </Box>
      </ExpandableSection>
      <Checkbox
        checked={values.isMonitoring}
        description="Count how many of your requests would be blocked by this WAF configuration. When ready, you can disable monitor mode to begin blocking requests."
        onChange={({ detail }) => onChange({ isMonitoring: detail.checked })}
      >
        Use monitor mode
      </Checkbox>
    </SpaceBetween>
  );
}

function ExistingWebAclField({ values, errors, onChange }: WebAclFieldsProps) {
  const webAcls = useWebAclOptions('CLOUDFRONT');
  const options = (webAcls.data ?? []).map(({ arn, name, description }) => ({
    value: arn,
    label: name,
    description: description ?? undefined,
  }));
  return (
    <FormField
      label={WEB_ACL_LABEL}
      description={
        <>
          Only those with the scope CloudFront (Global) can protect a distribution. You can{' '}
          <Link external href={wafPaths.createWebAcl}>
            create one
          </Link>{' '}
          in AWS WAF.
        </>
      }
      errorText={errors.arn}
      secondaryControl={
        <Button
          formAction="none"
          iconName="refresh"
          ariaLabel="Refresh protection packs (web ACLs)"
          loading={webAcls.isFetching}
          onClick={() => void webAcls.refetch()}
        />
      }
    >
      <Select
        options={options}
        // One that AWS WAF no longer has is still what the distribution stores
        selectedOption={
          values.arn
            ? (options.find(({ value }) => value === values.arn) ?? {
                value: values.arn,
                label: webAclName(values.arn),
              })
            : null
        }
        placeholder="Choose a protection pack (web ACL)"
        filteringType="auto"
        statusType={webAcls.isPending ? 'loading' : webAcls.isError ? 'error' : 'finished'}
        loadingText="Loading protection packs (web ACLs)"
        errorText="The protection packs (web ACLs) could not be loaded."
        recoveryText="Retry"
        onLoadItems={() => webAcls.isError && void webAcls.refetch()}
        empty="No protection packs (web ACLs)"
        onChange={({ detail }) => onChange({ arn: detail.selectedOption.value ?? null })}
      />
    </FormField>
  );
}

/** The step of the wizard, and the form of an existing distribution. */
export function WebAclFields({ values, errors, onChange }: WebAclFieldsProps) {
  return (
    <Container
      header={
        <Header variant="h2" info={<InfoLink topic="Web Application Firewall (WAF)" />}>
          Web Application Firewall (WAF)
        </Header>
      }
    >
      <SpaceBetween size="l">
        <Tiles
          ariaLabel="Security protections"
          columns={2}
          value={values.isEnabled ? ENABLED : DISABLED}
          items={[
            {
              value: ENABLED,
              label: 'Enable security protections',
              description:
                'Keep your application secure from the most common web threats and security vulnerabilities using AWS WAF. Blocked requests are stopped before they reach your web servers.',
            },
            {
              value: DISABLED,
              label: 'Do not enable security protections',
              description:
                'Select this option if your application does not need security protections from AWS WAF.',
            },
          ]}
          onChange={({ detail }) => onChange({ isEnabled: detail.value === ENABLED })}
        />
        {values.isEnabled && (
          <FormField label="WAF configuration">
            <RadioGroup
              value={values.usesExisting ? EXISTING : NEW}
              items={[
                {
                  value: NEW,
                  label: 'Create new WAF configuration',
                  description:
                    'Playground creates a protection pack (web ACL) with the included security protections.',
                },
                {
                  value: EXISTING,
                  label: 'Use existing WAF configuration',
                  description: 'Choose a protection pack (web ACL) of your own.',
                },
              ]}
              onChange={({ detail }) => onChange({ usesExisting: detail.value === EXISTING })}
            />
          </FormField>
        )}
        {values.isEnabled &&
          (values.usesExisting ? (
            <ExistingWebAclField values={values} errors={errors} onChange={onChange} />
          ) : (
            <RecommendedFields values={values} onChange={onChange} />
          ))}
      </SpaceBetween>
    </Container>
  );
}
