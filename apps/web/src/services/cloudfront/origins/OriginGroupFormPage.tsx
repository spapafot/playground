import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useSearchParams } from 'react-router-dom';

import { InfoLink } from '../../../components/InfoLink';
import { cloudFrontApi } from '../cloudfront-api';
import { orEmpty } from '../cloudfront-format';
import { cloudFrontPaths } from '../cloudfront-paths';
import type { DistributionDetail, OriginGroup } from '../cloudfront-types';
import { FormPage } from '../distribution/FormPage';
import { LoadedDistribution, PartNotFound } from '../distribution/LoadedDistribution';
import { usePartForm } from '../distribution/use-part-form';
import {
  FAILOVER_STATUS_CODES,
  fromOriginGroupValues,
  type OriginGroupErrors,
  type OriginGroupValues,
  toOriginGroupValues,
  validateOriginGroup,
} from './origin-group-form';

interface OriginGroupFormProps {
  distribution: DistributionDetail;
  /** Nothing for a new group. */
  groupId?: string;
}

/** Built without a capture. */
function OriginGroupForm({ distribution, groupId }: OriginGroupFormProps) {
  const { id: distributionId, origins, originGroups } = distribution;
  const takenNames = [...origins, ...originGroups].map(({ id }) => id);
  const { values, change, errors, isNew, pageProps } = usePartForm<
    OriginGroup,
    OriginGroupValues,
    OriginGroupErrors
  >({
    distribution,
    findPart: (state) => state.originGroups.find((group) => group.id === groupId),
    toValues: toOriginGroupValues,
    toSettings: fromOriginGroupValues,
    validate: (current, opened) => validateOriginGroup(current, opened, takenNames),
    save: (group, loaded) =>
      loaded
        ? cloudFrontApi.updateOriginGroup(distributionId, { ...group, loaded })
        : cloudFrontApi.createOriginGroup(distributionId, group),
    label: 'origin group',
    nameOf: (group) => group.id,
    backPath: cloudFrontPaths.distribution(distributionId, 'origins'),
    describe: (shown) => ({
      'Primary origin': shown.primaryId,
      'Secondary origin': shown.secondaryId,
      'Failover criteria': shown.statusCodes.join(', '),
    }),
  });

  const originSelect = (field: 'primaryId' | 'secondaryId', label: string) => (
    <FormField label={label} errorText={errors[field]}>
      <Select
        selectedOption={values[field] ? { value: values[field] } : null}
        options={origins.map((origin) => ({ value: origin.id, description: origin.domainName }))}
        placeholder="Choose an origin"
        onChange={({ detail }) => change({ [field]: detail.selectedOption.value ?? '' })}
      />
    </FormField>
  );

  return (
    <FormPage
      title={isNew ? 'Create origin group' : 'Edit origin group'}
      info={<InfoLink topic="Origin groups" />}
      submitLabel={isNew ? 'Create origin group' : 'Save changes'}
      {...pageProps}
    >
      <Container header={<Header variant="h2">Settings</Header>}>
        <SpaceBetween size="l">
          {isNew ? (
            <FormField
              label="Name"
              constraintText="The name can't be changed later."
              errorText={errors.name}
            >
              <Input
                value={values.name}
                onChange={({ detail }) => change({ name: detail.value })}
              />
            </FormField>
          ) : (
            <FormField label="Name" description="The name of an origin group can't be changed.">
              {orEmpty(values.name)}
            </FormField>
          )}
          {originSelect('primaryId', 'Primary origin')}
          {originSelect('secondaryId', 'Secondary origin')}
          <FormField
            label="Failover criteria"
            description="CloudFront sends the request to the secondary origin when the primary one answers with one of these status codes."
            errorText={errors.statusCodes}
          >
            <SpaceBetween size="xs">
              {FAILOVER_STATUS_CODES.map((code) => (
                <Checkbox
                  key={code}
                  checked={values.statusCodes.includes(code)}
                  onChange={({ detail }) =>
                    change({
                      statusCodes: detail.checked
                        ? [...values.statusCodes, code].sort((first, second) => first - second)
                        : values.statusCodes.filter((other) => other !== code),
                    })
                  }
                >
                  {code}
                </Checkbox>
              ))}
            </SpaceBetween>
          </FormField>
        </SpaceBetween>
      </Container>
    </FormPage>
  );
}

export function CreateOriginGroupPage() {
  return (
    <LoadedDistribution isForm>
      {(distribution) => <OriginGroupForm distribution={distribution} />}
    </LoadedDistribution>
  );
}

export function EditOriginGroupPage() {
  const groupId = useSearchParams()[0].get('group') ?? '';
  return (
    <LoadedDistribution isForm>
      {(distribution) =>
        distribution.originGroups.some((group) => group.id === groupId) ? (
          <OriginGroupForm distribution={distribution} groupId={groupId} />
        ) : (
          <PartNotFound
            part="Origin group"
            name={groupId}
            backHref={cloudFrontPaths.distribution(distribution.id, 'origins')}
          />
        )
      }
    </LoadedDistribution>
  );
}
