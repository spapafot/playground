import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useSearchParams } from 'react-router-dom';

import { ErrorOpenedSection } from '../../../components/ErrorOpenedSection';
import { cloudFrontApi } from '../cloudfront-api';
import { orEmpty } from '../cloudfront-format';
import { cloudFrontPaths } from '../cloudfront-paths';
import { useAccessControls } from '../cloudfront-queries';
import type { DistributionDetail, Origin, OriginAccessControl } from '../cloudfront-types';
import { FormPage } from '../forms/FormPage';
import { LoadedDistribution, PartNotFound } from '../distribution/LoadedDistribution';
import { usePartForm } from '../distribution/use-part-form';
import {
  ACCESS_LABELS,
  ADDITIONAL_FIELDS,
  controlTypeOf,
  fromOriginValues,
  IP_ADDRESS_LABELS,
  ORIGIN_HTTP_VERSION_LABELS,
  type OriginErrors,
  originKindOf,
  type OriginValues,
  PROTOCOL_LABELS,
  protocolFor,
  reapplyOrigin,
  SSL_PROTOCOLS,
  toOriginValues,
  validateOrigin,
} from './origin-form';
import { OriginAccessField } from './OriginAccessField';
import { ALL_ORIGIN_KINDS, OriginDomainField } from './OriginDomainField';
import {
  OriginHeaderFields,
  OriginPathField,
  OriginProtocolFields,
  OriginShieldFields,
  OriginTimeoutFields,
} from './OriginFields';

/** What a message says that the next save replaces. */
function describeOrigin(
  values: OriginValues,
  stored: Origin | undefined,
  accessControls: readonly OriginAccessControl[],
) {
  const controlType = controlTypeOf(values.domainName, stored);
  const controlId = (controlType && values.accessControlIds[controlType]) ?? '';
  return {
    'Origin domain': values.domainName,
    'Origin path': values.path,
    Protocol: PROTOCOL_LABELS[values.protocolPolicy] ?? values.protocolPolicy,
    'HTTP port': values.httpPort,
    'HTTPS port': values.httpsPort,
    'Minimum Origin SSL protocol': SSL_PROTOCOLS.filter((protocol) =>
      values.sslProtocols.includes(protocol),
    ).join(', '),
    'Origin access': ACCESS_LABELS[values.access],
    'Origin access control': accessControls.find(({ id }) => id === controlId)?.name ?? controlId,
    'Custom headers': values.customHeaders.map(({ name, value }) => `${name}: ${value}`).join(', '),
    'Origin Shield region': values.hasShield ? values.shieldRegion : '',
    'Connection attempts': values.connectionAttempts,
    'Connection timeout': values.connectionTimeout,
    'Response timeout': values.responseTimeout,
    'Response completion timeout': values.hasCompletionTimeout
      ? values.responseCompletionTimeout
      : '',
    'Keep-alive timeout': values.keepAliveTimeout,
    'Origin IP address type': IP_ADDRESS_LABELS[values.ipAddressType] ?? values.ipAddressType,
    'Origin HTTP version': ORIGIN_HTTP_VERSION_LABELS[values.httpVersion] ?? values.httpVersion,
  };
}

interface OriginFormProps {
  distribution: DistributionDetail;
  /** Nothing for a new origin. */
  originId?: string;
}

function OriginForm({ distribution, originId }: OriginFormProps) {
  const { id: distributionId } = distribution;
  const stored = distribution.origins.find((origin) => origin.id === originId);
  const { data: accessControls = [] } = useAccessControls();
  const takenNames = [...distribution.origins, ...distribution.originGroups].map(({ id }) => id);
  const { values, opened, change, errors, isNew, pageProps } = usePartForm<
    Origin,
    OriginValues,
    OriginErrors
  >({
    distribution,
    findPart: (state) => state.origins.find((origin) => origin.id === originId),
    toValues: toOriginValues,
    toSettings: fromOriginValues,
    validate: (current, opened) => validateOrigin(current, opened, { takenNames, stored }),
    save: (origin, loaded) =>
      loaded
        ? cloudFrontApi.updateOrigin(distributionId, { ...origin, loaded })
        : cloudFrontApi.createOrigin(distributionId, origin),
    label: 'origin',
    nameOf: (origin) => origin.id,
    backPath: cloudFrontPaths.distribution(distributionId, 'origins'),
    reapply: reapplyOrigin,
    describe: (shown) => describeOrigin(shown, stored, accessControls),
  });
  const isCustom = originKindOf(values.domainName, stored) === 'custom';
  const controlType = controlTypeOf(values.domainName, stored);
  const fields = { values, opened, errors, onChange: change };

  function changeDomain(domainName: string): void {
    // The console names an origin after its domain until the user enters a name
    const isNameUntouched = values.name === values.domainName;
    change({
      domainName,
      ...(isNew && { protocolPolicy: protocolFor(domainName) }),
      ...(isNew && isNameUntouched && { name: domainName }),
    });
  }

  return (
    <FormPage
      title={isNew ? 'Create origin' : 'Edit origin'}
      submitLabel={isNew ? 'Create origin' : 'Save changes'}
      {...pageProps}
    >
      <Container header={<Header variant="h2">Settings</Header>}>
        <SpaceBetween size="l">
          <OriginDomainField
            label="Origin domain"
            description="Choose an AWS origin, or enter your origin's domain name."
            constraintText="Enter a valid DNS domain name, such as an S3 bucket or HTTP server."
            placeholder="Choose origin"
            kinds={ALL_ORIGIN_KINDS}
            value={values.domainName}
            error={errors.domainName}
            onChange={changeDomain}
          />
          {isCustom && values.domainName.trim() !== '' && <OriginProtocolFields {...fields} />}
          <OriginPathField
            {...fields}
            description="Enter a URL path to append to the origin domain name for origin requests."
            placeholder="Enter the origin path"
          />
          {isNew ? (
            <FormField
              label="Name"
              description="Enter a name for this origin."
              constraintText="The name can't be changed later."
              errorText={errors.name}
            >
              <Input
                value={values.name}
                placeholder="Enter origin name"
                onChange={({ detail }) => change({ name: detail.value })}
              />
            </FormField>
          ) : (
            <FormField label="Name" description="The name of an origin can't be changed.">
              {orEmpty(values.name)}
            </FormField>
          )}
          {controlType && (
            <OriginAccessField
              {...fields}
              controlType={controlType}
              hasIdentity={Boolean(stored?.originAccessIdentity) && controlType === 's3'}
            />
          )}
          <OriginHeaderFields {...fields} />
          <OriginShieldFields {...fields} />
          <ErrorOpenedSection
            headerText="Additional settings"
            hasErrors={ADDITIONAL_FIELDS.some((field) => errors[field])}
          >
            <OriginTimeoutFields {...fields} isCustom={isCustom} />
          </ErrorOpenedSection>
        </SpaceBetween>
      </Container>
    </FormPage>
  );
}

export function CreateOriginPage() {
  return (
    <LoadedDistribution isForm>
      {(distribution) => <OriginForm distribution={distribution} />}
    </LoadedDistribution>
  );
}

export function EditOriginPage() {
  const originId = useSearchParams()[0].get('origin') ?? '';
  return (
    <LoadedDistribution isForm>
      {(distribution) =>
        distribution.origins.some((origin) => origin.id === originId) ? (
          <OriginForm distribution={distribution} originId={originId} />
        ) : (
          <PartNotFound
            part="Origin"
            name={originId}
            backHref={cloudFrontPaths.distribution(distribution.id, 'origins')}
          />
        )
      }
    </LoadedDistribution>
  );
}
