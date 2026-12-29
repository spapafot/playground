import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Link from '@cloudscape-design/components/link';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { dialogFailure } from '../../../components/dialog-failure';
import { DialogError } from '../../../components/DialogError';
import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { DEFAULT_REGION } from '../../../config';
import { useNotifications } from '../../../shell/notifications';
import { route53Paths } from '../route53-paths';
import { useCreateHostedZone } from '../route53-queries';
import type { HostedZoneTier } from '../route53-types';
import {
  type NewZoneErrors,
  type NewZoneValues,
  toCreateInput,
  validateNewZone,
} from './hosted-zone-form';
import { VpcsContainer } from './VpcsContainer';
import { DescriptionField, PublicDnsFallbackField, ZoneTagsContainer } from './ZoneFields';

const TITLE = 'Create hosted zone';
const PRICING_URL = 'https://aws.amazon.com/route53/pricing/';
const START_VALUES: NewZoneValues = {
  name: '',
  description: '',
  isPrivate: false,
  tier: 'STANDARD',
  isPublicDnsFallbackEnabled: false,
  vpcs: [{ key: 0, vpcId: null, region: DEFAULT_REGION }],
  tags: [],
};

function FeatureList({ intro, features }: { intro: string; features: readonly string[] }) {
  return (
    <>
      {intro}
      <ul>
        {features.map((feature) => (
          <li key={feature}>{feature}</li>
        ))}
      </ul>
    </>
  );
}

export function CreateHostedZonePage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const createZone = useCreateHostedZone();
  const failure = dialogFailure(createZone.error, 'Failed to create hosted zone');
  const [values, setValues] = useState(START_VALUES);
  // Errors stay hidden until the first submit, then follow every edit
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors: NewZoneErrors = hasSubmitted ? validateNewZone(values) : {};

  function change(changes: Partial<NewZoneValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (Object.keys(validateNewZone(values)).length > 0) return;
    createZone.mutate(toCreateInput(values), {
      onSuccess: (zone) => {
        notify({
          type: 'success',
          content: `${zone.name} was successfully created. Now you can create records in the hosted zone to specify how you want Route 53 to route traffic for your domain.`,
        });
        navigate(route53Paths.hostedZone(zone.id));
      },
    });
  }

  return (
    <ContentLayout
      header={
        <Header variant="h1" info={<InfoLink topic={TITLE} />}>
          {TITLE}
        </Header>
      }
    >
      <form onSubmit={submit} noValidate>
        <Form
          actions={
            <FormActions
              submitLabel="Create hosted zone"
              isSubmitting={createZone.isPending}
              onCancel={() => navigate(route53Paths.hostedZones)}
            />
          }
        >
          <SpaceBetween size="l">
            <Container
              header={
                <Header
                  variant="h2"
                  description="A hosted zone is a container that holds information about how you want to route traffic for a domain, such as example.com, and its subdomains."
                >
                  Hosted zone configuration
                </Header>
              }
            >
              <SpaceBetween size="l">
                <FormField
                  label="Domain name"
                  info={<InfoLink topic="Domain name" />}
                  description="This is the name of the domain that you want to route traffic for."
                  constraintText={
                    'Valid characters: a-z, 0-9, ! " # $ % & \' ( ) * + , - / : ; < = > ? @ [ \\ ] ^ _ ` { | } . ~'
                  }
                  errorText={errors.name}
                >
                  <Input
                    value={values.name}
                    placeholder="example.com"
                    spellcheck={false}
                    onChange={({ detail }) => change({ name: detail.value })}
                  />
                </FormField>
                <DescriptionField
                  value={values.description}
                  error={errors.description}
                  onChange={(description) => change({ description })}
                />
                <FormField
                  label="Type"
                  info={<InfoLink topic="Type" />}
                  description="The type indicates whether you want to route traffic on the internet or in an Amazon VPC."
                >
                  <Tiles
                    ariaLabel="Type"
                    value={values.isPrivate ? 'private' : 'public'}
                    onChange={({ detail }) => change({ isPrivate: detail.value === 'private' })}
                    items={[
                      {
                        value: 'public',
                        label: 'Public hosted zone',
                        description:
                          'A public hosted zone determines how traffic is routed on the internet.',
                      },
                      {
                        value: 'private',
                        label: 'Private hosted zone',
                        description:
                          'A private hosted zone determines how traffic is routed within an Amazon VPC.',
                      },
                    ]}
                  />
                </FormField>
                <FormField
                  label="Tier"
                  description={
                    <>
                      Choose the tier for this hosted zone. Advanced offers additional features to
                      protect your hosted zone from risky changes.{' '}
                      <Link external fontSize="body-s" href={PRICING_URL}>
                        View pricing
                      </Link>
                    </>
                  }
                >
                  <Tiles
                    ariaLabel="Tier"
                    value={values.tier}
                    onChange={({ detail }) => {
                      const tier = detail.value as HostedZoneTier;
                      change({
                        tier,
                        ...(tier === 'STANDARD' && { isPublicDnsFallbackEnabled: false }),
                      });
                    }}
                    items={[
                      {
                        value: 'STANDARD',
                        label: 'Standard',
                        description: (
                          <FeatureList
                            intro="A container for records that route traffic to your domain and its subdomains. Includes:"
                            features={['Record set protection', 'Name server integrity checks']}
                          />
                        ),
                      },
                      {
                        value: 'ADVANCED',
                        label: 'Advanced',
                        description: (
                          <FeatureList
                            intro="Offers additional guardrails and resilience features:"
                            features={[
                              'Record/delegation deletion checks',
                              '365 days of change history',
                              ...(values.isPrivate ? ['Public DNS fallback'] : []),
                            ]}
                          />
                        ),
                      },
                    ]}
                  />
                </FormField>
                {values.isPrivate && (
                  <PublicDnsFallbackField
                    checked={values.isPublicDnsFallbackEnabled}
                    disabled={values.tier === 'STANDARD'}
                    onChange={(isPublicDnsFallbackEnabled) =>
                      change({ isPublicDnsFallbackEnabled })
                    }
                  />
                )}
              </SpaceBetween>
            </Container>
            {values.isPrivate && (
              <VpcsContainer
                vpcs={values.vpcs}
                error={errors.vpcs}
                rowErrors={errors.vpcRows}
                onChange={(vpcs) => change({ vpcs })}
              />
            )}
            <ZoneTagsContainer
              tags={values.tags}
              errors={errors.tags}
              onChange={(tags) => change({ tags })}
            />
            {failure && <DialogError error={failure} />}
          </SpaceBetween>
        </Form>
      </form>
    </ContentLayout>
  );
}
