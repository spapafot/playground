import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';

import { InfoLink } from '../../../components/InfoLink';
import type { BehaviorErrors } from '../behaviors/behavior-form';
import {
  CachePolicyFields,
  ResponseHeadersPolicyField,
  ViewerFields,
} from '../behaviors/BehaviorFields';
import { domainKindOf, type OriginErrors } from '../origins/origin-form';
import { ALL_ORIGIN_KINDS, OriginDomainField } from '../origins/OriginDomainField';
import {
  OriginHeaderFields,
  OriginPathField,
  OriginProtocolFields,
  OriginShieldFields,
  OriginTimeoutFields,
} from '../origins/OriginFields';
import {
  canGrantAccess,
  type CreateValues,
  ORIGIN_TYPES,
  type OriginType,
  withDomainName,
  withOriginType,
} from './create-form';

const RECOMMENDED = 'recommended';
const CUSTOMIZED = 'customized';

interface SpecifyOriginStepProps {
  values: CreateValues;
  errors: { origin: OriginErrors; behavior: BehaviorErrors };
  onChange: (values: CreateValues) => void;
}

function AccessField({ values, onChange }: Omit<SpecifyOriginStepProps, 'errors'>) {
  const isBucket = domainKindOf(values.origin.domainName) === 's3';
  const label = isBucket
    ? 'Allow private S3 bucket access to CloudFront'
    : 'Allow private Lambda function access to CloudFront';
  return (
    <FormField
      label={label}
      info={<InfoLink topic="Allow private access to CloudFront" />}
      description={
        isBucket
          ? 'CloudFront will update your S3 bucket policy to allow CloudFront to access your S3 bucket. The policy allows CloudFront to access the bucket only when the request is on behalf of the CloudFront distribution that contains the S3 origin.'
          : 'CloudFront will create an origin access control and sign its requests to your function.'
      }
    >
      <Checkbox
        checked={values.grantsAccess}
        onChange={({ detail }) => onChange({ ...values, grantsAccess: detail.checked })}
      >
        {label} - Recommended
      </Checkbox>
    </FormField>
  );
}

export function SpecifyOriginStep({ values, errors, onChange }: SpecifyOriginStepProps) {
  const { originType, origin, behavior } = values;
  const texts = ORIGIN_TYPES[originType];
  const isCustom = domainKindOf(origin.domainName) !== 's3';
  const originFields = {
    values: origin,
    errors: errors.origin,
    onChange: (changes: Partial<typeof origin>) =>
      onChange({ ...values, origin: { ...origin, ...changes } }),
  };
  const behaviorFields = {
    values: behavior,
    errors: errors.behavior,
    onChange: (changes: Partial<typeof behavior>) =>
      onChange({ ...values, behavior: { ...behavior, ...changes } }),
  };

  return (
    <SpaceBetween size="l">
      <Container
        header={
          <Header
            variant="h2"
            description="Your origin is where your content (such as a website or app) lives."
          >
            Origin type
          </Header>
        }
      >
        <Tiles
          ariaLabel="Origin type"
          columns={3}
          value={originType}
          items={Object.entries(ORIGIN_TYPES).map(([value, { label, description }]) => ({
            value,
            label,
            description,
          }))}
          onChange={({ detail }) => onChange(withOriginType(values, detail.value as OriginType))}
        />
      </Container>
      <Container header={<Header variant="h2">Origin</Header>}>
        <SpaceBetween size="l">
          <OriginDomainField
            // The list of another type starts anew
            key={originType}
            label={texts.originLabel}
            info={<InfoLink topic="Origin domain" />}
            description="Choose an AWS origin, or enter your origin's domain name."
            placeholder={texts.placeholder}
            kinds={originType === 'other' ? ALL_ORIGIN_KINDS : [originType]}
            value={origin.domainName}
            error={errors.origin.domainName ?? errors.origin.name}
            onChange={(domainName) => onChange(withDomainName(values, domainName))}
          />
          <OriginPathField
            {...originFields}
            description="The directory path within your origin where your content is stored."
            placeholder="/path"
          />
        </SpaceBetween>
      </Container>
      <Container
        header={
          <Header
            variant="h2"
            info={<InfoLink topic="Default settings of an origin type" />}
            description="CloudFront provides default origin and cache settings based on what origin you selected."
          >
            Settings
          </Header>
        }
      >
        <SpaceBetween size="l">
          {canGrantAccess(values) && <AccessField values={values} onChange={onChange} />}
          <FormField
            label="Origin settings"
            description="Origin settings control how CloudFront connects to the specified origin."
          >
            <RadioGroup
              value={values.customizesOrigin ? CUSTOMIZED : RECOMMENDED}
              items={[
                { value: RECOMMENDED, label: 'Use recommended origin settings' },
                { value: CUSTOMIZED, label: 'Customize origin settings' },
              ]}
              onChange={({ detail }) =>
                onChange({ ...values, customizesOrigin: detail.value === CUSTOMIZED })
              }
            />
          </FormField>
          {values.customizesOrigin && (
            <SpaceBetween size="l">
              {isCustom && <OriginProtocolFields {...originFields} />}
              <OriginHeaderFields {...originFields} />
              <OriginShieldFields {...originFields} />
              <OriginTimeoutFields {...originFields} isCustom={isCustom} />
            </SpaceBetween>
          )}
          <FormField
            label="Cache settings"
            description="Cache settings determine when CloudFront serves cached content and when it fetches new content from the origin."
          >
            <RadioGroup
              value={values.customizesCache ? CUSTOMIZED : RECOMMENDED}
              items={[
                {
                  value: RECOMMENDED,
                  label: `Use recommended cache settings tailored to serving ${texts.contentLabel} content`,
                },
                { value: CUSTOMIZED, label: 'Customize cache settings' },
              ]}
              onChange={({ detail }) =>
                onChange({ ...values, customizesCache: detail.value === CUSTOMIZED })
              }
            />
          </FormField>
          {values.customizesCache && (
            <SpaceBetween size="l">
              <ViewerFields {...behaviorFields} />
              <CachePolicyFields {...behaviorFields} />
              <ResponseHeadersPolicyField {...behaviorFields} />
            </SpaceBetween>
          )}
        </SpaceBetween>
      </Container>
    </SpaceBetween>
  );
}
