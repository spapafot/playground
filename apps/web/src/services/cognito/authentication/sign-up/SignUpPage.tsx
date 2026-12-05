import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { InfoLink } from '../../../../components/InfoLink';
import { EMPTY_VALUE } from '../../../../config';
import type { SchemaAttribute, UserPoolDetail } from '../../cognito-types';
import {
  ATTRIBUTES_TO_VERIFY_LABELS,
  attributesToVerifyOption,
  formatEnabled,
  formatYesNo,
  VERIFIABLE_ATTRIBUTE_LABELS,
} from '../authentication-format';
import { authenticationPaths } from '../authentication-paths';
import { PoolSettingsContent } from '../components/PoolSettingsContent';
import { SettingsContainer } from '../components/SettingsContainer';
import { ValueList } from '../components/ValueList';
import { customAttributes, isVerifiableAttribute, requiredAttributeNames } from './sign-up-format';

function AttributeVerificationContainer({ pool }: { pool: UserPoolDetail }) {
  const verifyOption = attributesToVerifyOption(pool.autoVerifiedAttributes);
  const keptAttributes =
    pool.attributesRequireVerificationBeforeUpdate.filter(isVerifiableAttribute);
  return (
    <SettingsContainer
      title="Attribute verification and user account confirmation"
      description="Choose between Cognito-assisted and self-managed user attribute verification and account confirmation. Only verified attributes can be used for sign-in, account recovery, and MFA. A user account must be confirmed either by attribute verification, or user pool administrator confirmation, before a user is allowed to sign in."
      edit={{
        href: authenticationPaths.edit(pool.id, 'attributeVerification'),
        ariaLabel: 'Edit attribute verification and user account confirmation',
      }}
    >
      <SpaceBetween size="l">
        <SpaceBetween size="s">
          <Box variant="h3">Cognito-assisted verification and confirmation</Box>
          <KeyValuePairs
            columns={2}
            items={[
              {
                label: 'Allow Cognito to automatically send messages to verify and confirm',
                value: formatYesNo(verifyOption !== null),
              },
              {
                label: 'Attributes to verify',
                value: verifyOption ? ATTRIBUTES_TO_VERIFY_LABELS[verifyOption] : EMPTY_VALUE,
              },
            ]}
          />
        </SpaceBetween>
        <SpaceBetween size="s">
          <Box variant="h3">Verifying attribute changes</Box>
          <KeyValuePairs
            columns={2}
            items={[
              {
                label: 'Keep original attribute value active when an update is pending',
                value: formatEnabled(keptAttributes.length > 0),
              },
              ...(keptAttributes.length > 0
                ? [
                    {
                      label: 'Active attribute values when an update is pending',
                      value: (
                        <ValueList
                          values={keptAttributes.map((name) => VERIFIABLE_ATTRIBUTE_LABELS[name])}
                        />
                      ),
                    },
                  ]
                : []),
            ]}
          />
        </SpaceBetween>
      </SpaceBetween>
    </SettingsContainer>
  );
}

function RequiredAttributesContainer({ pool }: { pool: UserPoolDetail }) {
  const names = requiredAttributeNames(pool);
  return (
    <SettingsContainer
      title="Required attributes"
      description="View the attributes that are required when a new user is created. When you create a user pool, you can choose required attributes from the set of standard attributes built in to Cognito."
    >
      <KeyValuePairs
        items={[
          {
            label: 'Required attributes',
            value: names.length > 0 ? names.join(', ') : EMPTY_VALUE,
          },
        ]}
      />
    </SettingsContainer>
  );
}

const CUSTOM_ATTRIBUTE_COLUMNS: TableProps.ColumnDefinition<SchemaAttribute>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: (attribute) => attribute.name,
    sortingField: 'name',
  },
  { id: 'type', header: 'Type', cell: (attribute) => attribute.dataType },
  {
    id: 'minimum',
    header: 'Min value/length',
    cell: (attribute) => attribute.minimum ?? EMPTY_VALUE,
  },
  {
    id: 'maximum',
    header: 'Max value/length',
    cell: (attribute) => attribute.maximum ?? EMPTY_VALUE,
  },
  { id: 'mutable', header: 'Mutable', cell: (attribute) => formatYesNo(attribute.mutable) },
];

function CustomAttributesTable({ pool }: { pool: UserPoolDetail }) {
  const navigate = useNavigate();
  const [isDescending, setIsDescending] = useState(false);
  const attributes = customAttributes(pool);
  const sorted = [...attributes].sort((first, second) =>
    isDescending ? second.name.localeCompare(first.name) : first.name.localeCompare(second.name),
  );
  const addHref = authenticationPaths.edit(pool.id, 'customAttributes');
  const addButton = <Button onClick={() => navigate(addHref)}>Add custom attributes</Button>;
  return (
    <Table
      items={sorted}
      columnDefinitions={CUSTOM_ATTRIBUTE_COLUMNS}
      sortingColumn={CUSTOM_ATTRIBUTE_COLUMNS[0]}
      sortingDescending={isDescending}
      onSortingChange={({ detail }) => setIsDescending(detail.isDescending ?? false)}
      variant="container"
      header={
        <Header
          variant="h2"
          counter={`(${attributes.length})`}
          info={<InfoLink topic="Custom attributes" />}
          description="Personalize the sign-up experience by adding up to 50 custom attributes. Custom attribute names can't be changed after a user pool has been created."
          actions={addButton}
        >
          Custom attributes
        </Header>
      }
      empty={
        <Box textAlign="center" color="inherit">
          <SpaceBetween size="m">
            <b>No custom attributes found</b>
            {addButton}
          </SpaceBetween>
        </Box>
      }
    />
  );
}

function SelfServiceSignUpContainer({ pool }: { pool: UserPoolDetail }) {
  return (
    <SettingsContainer
      title="Self-service sign-up"
      description="Choose whether new users of your app can register for an account themselves."
      edit={{
        href: authenticationPaths.edit(pool.id, 'selfRegistration'),
        ariaLabel: 'Edit self-service sign-up',
      }}
    >
      <KeyValuePairs
        items={[
          { label: 'Self-registration', value: formatEnabled(!pool.allowAdminCreateUserOnly) },
        ]}
      />
    </SettingsContainer>
  );
}

export function SignUpPage() {
  const { poolId = '' } = useParams();
  return (
    <ContentLayout
      header={
        <Header variant="h1" info={<InfoLink topic="Sign-up" />}>
          Sign-up
        </Header>
      }
    >
      <PoolSettingsContent poolId={poolId}>
        {(pool) => (
          <SpaceBetween size="l">
            <AttributeVerificationContainer pool={pool} />
            <RequiredAttributesContainer pool={pool} />
            <CustomAttributesTable pool={pool} />
            <SelfServiceSignUpContainer pool={pool} />
          </SpaceBetween>
        )}
      </PoolSettingsContent>
    </ContentLayout>
  );
}
