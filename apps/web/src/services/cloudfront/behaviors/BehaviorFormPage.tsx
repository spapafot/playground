import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useSearchParams } from 'react-router-dom';

import { InfoLink } from '../../../components/InfoLink';
import { cloudFrontApi } from '../cloudfront-api';
import { behaviorLabel, VIEWER_PROTOCOL_LABELS } from '../cloudfront-format';
import { cloudFrontPaths } from '../cloudfront-paths';
import type { Behavior, DistributionDetail } from '../cloudfront-types';
import { AdditionalSettings } from '../distribution/AdditionalSettings';
import { FormPage } from '../distribution/FormPage';
import { LoadedDistribution, PartNotFound } from '../distribution/LoadedDistribution';
import { usePartForm } from '../distribution/use-part-form';
import {
  type BehaviorErrors,
  type BehaviorValues,
  fromBehaviorValues,
  reapplyBehavior,
  toBehaviorValues,
  validateBehavior,
} from './behavior-form';
import { CacheKeyFields, ResponseHeadersPolicyField, ViewerFields } from './BehaviorFields';
import { usePolicyName } from './PolicySelect';

const NO = 'no';
const YES = 'yes';
const YES_NO_ITEMS = [
  { value: NO, label: 'No' },
  { value: YES, label: 'Yes' },
];

interface BehaviorFormProps {
  distribution: DistributionDetail;
  /** The pattern of the behavior to edit, null for the default one. Nothing for a new behavior. */
  editedPattern?: string | null;
}

function BehaviorForm({ distribution, editedPattern }: BehaviorFormProps) {
  const { id: distributionId, origins, originGroups, behaviors } = distribution;
  const isDefault = editedPattern === null;
  const policyName = usePolicyName();
  const takenPatterns = behaviors.flatMap(({ pathPattern }) =>
    pathPattern === null || pathPattern === editedPattern ? [] : [pathPattern],
  );
  const { values, change, errors, isNew, pageProps } = usePartForm<
    Behavior,
    BehaviorValues,
    BehaviorErrors
  >({
    distribution,
    findPart: (state) => state.behaviors.find((behavior) => behavior.pathPattern === editedPattern),
    toValues: toBehaviorValues,
    toSettings: (current) => fromBehaviorValues(current, isDefault),
    validate: (current, opened) => validateBehavior(current, opened, { isDefault, takenPatterns }),
    save: (behavior, loaded) =>
      loaded
        ? cloudFrontApi.updateBehavior(distributionId, { ...behavior, loaded })
        : cloudFrontApi.createBehavior(distributionId, behavior),
    label: 'behavior',
    nameOf: ({ pathPattern }) => behaviorLabel(pathPattern),
    backPath: cloudFrontPaths.distribution(distributionId, 'behaviors'),
    reapply: reapplyBehavior,
    describe: (shown) => ({
      'Path pattern': isDefault ? '' : shown.pathPattern,
      'Origin and origin groups': shown.targetOriginId,
      'Compress objects automatically': shown.isCompressed ? 'Yes' : 'No',
      'Viewer protocol policy':
        VIEWER_PROTOCOL_LABELS[shown.viewerProtocolPolicy] ?? shown.viewerProtocolPolicy,
      'Allowed HTTP methods': shown.allowedMethods.join(', '),
      'Cache policy': shown.usesPolicies
        ? (policyName('cachePolicies', shown.cachePolicyId) ?? '')
        : 'Legacy cache settings',
      'Origin request policy':
        policyName('originRequestPolicies', shown.originRequestPolicyId) ?? '',
      'Response headers policy':
        policyName('responseHeadersPolicies', shown.responseHeadersPolicyId) ?? '',
      'Smooth streaming': shown.isSmoothStreaming ? 'Yes' : 'No',
    }),
  });
  const fields = { values, errors, onChange: change };

  return (
    <FormPage
      title={isNew ? 'Create behavior' : 'Edit behavior'}
      submitLabel={isNew ? 'Create behavior' : 'Save changes'}
      {...pageProps}
    >
      <Container header={<Header variant="h2">Settings</Header>}>
        <SpaceBetween size="l">
          {isDefault ? (
            <FormField label="Path pattern" info={<InfoLink topic="Path pattern" />}>
              {behaviorLabel(null)}
            </FormField>
          ) : (
            <FormField
              label="Path pattern"
              info={<InfoLink topic="Path pattern" />}
              errorText={errors.pathPattern}
            >
              <Input
                value={values.pathPattern}
                placeholder="Example path pattern: /images"
                onChange={({ detail }) => change({ pathPattern: detail.value })}
              />
            </FormField>
          )}
          <FormField label="Origin and origin groups" errorText={errors.targetOriginId}>
            <Select
              selectedOption={values.targetOriginId ? { value: values.targetOriginId } : null}
              options={[
                {
                  label: 'Origins',
                  options: origins.map(({ id, domainName }) => ({
                    value: id,
                    description: domainName,
                  })),
                },
                ...(originGroups.length > 0
                  ? [
                      {
                        label: 'Origin groups',
                        options: originGroups.map(({ id }) => ({ value: id })),
                      },
                    ]
                  : []),
              ]}
              placeholder="Select an origin or origin group"
              onChange={({ detail }) =>
                change({ targetOriginId: detail.selectedOption.value ?? '' })
              }
            />
          </FormField>
          <FormField
            label="Compress objects automatically"
            info={<InfoLink topic="Compress objects automatically" />}
          >
            <RadioGroup
              value={values.isCompressed ? YES : NO}
              items={YES_NO_ITEMS}
              onChange={({ detail }) => change({ isCompressed: detail.value === YES })}
            />
          </FormField>
        </SpaceBetween>
      </Container>
      <Container header={<Header variant="h2">Viewer</Header>}>
        <SpaceBetween size="l">
          <ViewerFields {...fields} />
        </SpaceBetween>
      </Container>
      <Container
        header={
          <Header
            variant="h2"
            info={<InfoLink topic="Cache key and origin requests" />}
            description="We recommend using a cache policy and origin request policy to control the cache key and origin requests."
          >
            Cache key and origin requests
          </Header>
        }
      >
        <SpaceBetween size="l">
          <CacheKeyFields {...fields} />
          <ResponseHeadersPolicyField {...fields} />
          <AdditionalSettings>
            <FormField
              label="Smooth streaming"
              description="Choose No if your origin is configured to use Microsoft IIS for Smooth Streaming."
            >
              <RadioGroup
                value={values.isSmoothStreaming ? YES : NO}
                items={YES_NO_ITEMS}
                onChange={({ detail }) => change({ isSmoothStreaming: detail.value === YES })}
              />
            </FormField>
          </AdditionalSettings>
        </SpaceBetween>
      </Container>
    </FormPage>
  );
}

export function CreateBehaviorPage() {
  return (
    <LoadedDistribution isForm>
      {(distribution) => <BehaviorForm distribution={distribution} />}
    </LoadedDistribution>
  );
}

export function EditBehaviorPage() {
  const editedPattern = useSearchParams()[0].get('pattern');
  return (
    <LoadedDistribution isForm>
      {(distribution) =>
        distribution.behaviors.some(({ pathPattern }) => pathPattern === editedPattern) ? (
          <BehaviorForm distribution={distribution} editedPattern={editedPattern} />
        ) : (
          <PartNotFound
            part="Behavior"
            name={behaviorLabel(editedPattern)}
            backHref={cloudFrontPaths.distribution(distribution.id, 'behaviors')}
          />
        )
      }
    </LoadedDistribution>
  );
}
