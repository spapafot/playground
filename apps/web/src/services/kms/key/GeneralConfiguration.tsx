import Button from '@cloudscape-design/components/button';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs, {
  type KeyValuePairsProps,
} from '@cloudscape-design/components/key-value-pairs';
import { useState } from 'react';

import { CopyableValue } from '../../../components/CopyableValue';
import {
  formatAliases,
  formatKeyState,
  formatKmsDateTime,
  formatRegionality,
  formatText,
} from '../kms-format';
import type { KeyDetail } from '../kms-types';
import { EditDescriptionModal } from './EditDescriptionModal';

function formatLastUsed(key: KeyDetail): string {
  if (!key.lastUsed) return 'No record since key creation';
  const date = formatKmsDateTime(key.lastUsed.date);
  return key.lastUsed.operation ? `${date} (${key.lastUsed.operation})` : date;
}

interface GeneralConfigurationProps {
  keyDetail: KeyDetail;
  /** Customer managed keys: Edit changes the description (built without a capture). */
  canEditDescription: boolean;
  /** False on keys pending deletion, which refuse every change. */
  editable: boolean;
}

/** The captured "General configuration": three columns filled top to bottom. */
export function GeneralConfiguration({
  keyDetail,
  canEditDescription,
  editable,
}: GeneralConfigurationProps) {
  const [isEditing, setIsEditing] = useState(false);
  const columns: KeyValuePairsProps.Item[][] = [
    [
      { label: 'Alias', value: formatAliases(keyDetail.aliases) },
      {
        label: 'ARN',
        value: (
          <CopyableValue label={`ARN for key ID ${keyDetail.keyId}`} value={keyDetail.arn}>
            {keyDetail.arn}
          </CopyableValue>
        ),
      },
      { label: 'Current key material ID', value: formatText(keyDetail.currentKeyMaterialId) },
    ],
    [
      { label: 'Status', value: formatKeyState(keyDetail.keyState) },
      { label: 'Description', value: formatText(keyDetail.description) },
    ],
    [
      { label: 'Creation date', value: formatKmsDateTime(keyDetail.creationDate) },
      { label: 'Last used', value: formatLastUsed(keyDetail) },
      { label: 'Regionality', value: formatRegionality(keyDetail.multiRegion) },
      ...(keyDetail.deletionDate
        ? [{ label: 'Scheduled deletion date', value: formatKmsDateTime(keyDetail.deletionDate) }]
        : []),
    ],
  ];

  return (
    <Container
      header={
        <Header
          variant="h2"
          actions={
            canEditDescription ? (
              <Button
                ariaLabel="Edit description"
                disabled={!editable}
                onClick={() => setIsEditing(true)}
              >
                Edit
              </Button>
            ) : undefined
          }
        >
          General configuration
        </Header>
      }
    >
      <ColumnLayout columns={3} variant="text-grid">
        {columns.map((items, index) => (
          <KeyValuePairs key={index} columns={1} items={items} />
        ))}
      </ColumnLayout>
      {isEditing && (
        <EditDescriptionModal
          keyId={keyDetail.keyId}
          description={keyDetail.description}
          onDismiss={() => setIsEditing(false)}
        />
      )}
    </Container>
  );
}
