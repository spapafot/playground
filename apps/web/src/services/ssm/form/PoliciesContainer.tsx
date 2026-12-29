import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Alert from '@cloudscape-design/components/alert';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { DateTimeField } from '../../../components/DateTimeField';
import {
  EMPTY_NOTIFICATION,
  type ExpirationKind,
  NOTIFICATION_TYPE_LABELS,
  type NotificationDraft,
  type NotificationType,
  type PoliciesDraft,
  type PoliciesErrors,
  type TimeUnit,
} from '../parameter-policies';
import { OptionalLabel } from './OptionalLabel';
import './policies.css';

const EXPIRATION_ITEMS: { value: ExpirationKind; label: string }[] = [
  { value: 'none', label: 'No expiration policy' },
  { value: 'absolute', label: 'Absolute time' },
  { value: 'relative', label: 'Relative time' },
];
const UNIT_OPTIONS = [
  { value: 'Hours', label: 'Hours' },
  { value: 'Days', label: 'Days' },
];
const TYPE_OPTIONS = Object.entries(NOTIFICATION_TYPE_LABELS).map(([value, label]) => ({
  value,
  label,
}));

interface PoliciesContainerProps {
  /** Null when the stored policies have no fields here. */
  value: PoliciesDraft | null;
  errors?: PoliciesErrors;
  onChange: (policies: PoliciesDraft) => void;
}

interface UnitSelectProps {
  value: TimeUnit;
  ariaLabel?: string;
  onChange: (unit: TimeUnit) => void;
}

function UnitSelect({ value, ariaLabel, onChange }: UnitSelectProps) {
  return (
    <Select
      selectedOption={{ value, label: value }}
      options={UNIT_OPTIONS}
      ariaLabel={ariaLabel}
      onChange={({ detail }) => onChange(detail.selectedOption.value as TimeUnit)}
    />
  );
}

function ExpirationFields({
  value,
  errors,
  onChange,
}: PoliciesContainerProps & { value: PoliciesDraft }) {
  const { expiration, expiresAt, expiresIn } = value;
  return (
    <SpaceBetween size="m">
      <FormField
        label="Parameter expiration"
        description="Specify how long the parameter is available in Parameter Store, as either a point-in-time or lifetime. The parameter is deleted after the specified date."
        stretch
      >
        <RadioGroup
          value={expiration}
          items={EXPIRATION_ITEMS}
          onChange={({ detail }) =>
            onChange({ ...value, expiration: detail.value as ExpirationKind })
          }
        />
      </FormField>
      {expiration === 'absolute' && (
        <DateTimeField
          label="Expiration date and time"
          value={expiresAt}
          constraintText="Enter the time in UTC."
          errorText={errors?.expiration}
          onChange={(changed) => onChange({ ...value, expiresAt: changed })}
        />
      )}
      {expiration === 'relative' && (
        <FormField
          label="Expires in"
          constraintText="Counts from the moment you save the parameter."
          errorText={errors?.expiration}
        >
          <SpaceBetween direction="horizontal" size="xs">
            <Input
              value={expiresIn.amount}
              inputMode="numeric"
              ariaLabel="Expires in"
              onChange={({ detail }) =>
                onChange({ ...value, expiresIn: { ...expiresIn, amount: detail.value } })
              }
            />
            <UnitSelect
              value={expiresIn.unit}
              ariaLabel="Unit"
              onChange={(unit) => onChange({ ...value, expiresIn: { ...expiresIn, unit } })}
            />
          </SpaceBetween>
        </FormField>
      )}
    </SpaceBetween>
  );
}

function NotificationsField({
  value,
  errors,
  onChange,
}: PoliciesContainerProps & { value: PoliciesDraft }) {
  const rows = value.notifications;
  const setRows = (notifications: NotificationDraft[]) => onChange({ ...value, notifications });
  const updateRow = (index: number, changes: Partial<NotificationDraft>) =>
    setRows(rows.map((row, rowIndex) => (rowIndex === index ? { ...row, ...changes } : row)));

  return (
    <FormField
      label="Notification policies"
      description="Create notification policies to send notifications from CloudWatch Events. Notifications can be based on when this parameter expires, or if the parameter has not changed for a given period of time."
      errorText={errors?.count}
      stretch
    >
      <div className="ssm-policy-rows">
        <AttributeEditor
          items={rows}
          addButtonText="Add policy"
          removeButtonText="Remove policy"
          removeButtonAriaLabel={(row) => `Remove policy ${rows.indexOf(row) + 1}`}
          empty="No notification policies."
          gridLayout={[{ rows: [[2, 2, 2]], removeButton: { width: 'auto' } }]}
          definition={[
            {
              label: 'Policy type',
              control: ({ type }, index) => (
                <Select
                  selectedOption={type && { value: type, label: NOTIFICATION_TYPE_LABELS[type] }}
                  options={TYPE_OPTIONS}
                  placeholder="Select a notification type"
                  onChange={({ detail }) =>
                    updateRow(index, { type: detail.selectedOption.value as NotificationType })
                  }
                />
              ),
              errorText: (_row, index) => errors?.notifications?.[index]?.type,
            },
            {
              label: 'Policy value',
              control: ({ amount }, index) => (
                <Input
                  value={amount}
                  inputMode="numeric"
                  onChange={({ detail }) => updateRow(index, { amount: detail.value })}
                />
              ),
              errorText: (_row, index) => errors?.notifications?.[index]?.amount,
            },
            {
              label: 'Value type',
              control: ({ unit }, index) => (
                <UnitSelect
                  value={unit}
                  onChange={(changed) => updateRow(index, { unit: changed })}
                />
              ),
            },
          ]}
          onAddButtonClick={() => setRows([...rows, EMPTY_NOTIFICATION])}
          onRemoveButtonClick={({ detail }) =>
            setRows(rows.filter((_row, index) => index !== detail.itemIndex))
          }
        />
      </div>
    </FormField>
  );
}

/** The policies of an advanced parameter. The two times are built without a capture. */
export function PoliciesContainer({ value, errors, onChange }: PoliciesContainerProps) {
  return (
    <Container
      header={
        <Header variant="h2">
          <OptionalLabel>Parameter policies</OptionalLabel>
        </Header>
      }
    >
      {value ? (
        <SpaceBetween size="l">
          <ExpirationFields value={value} errors={errors} onChange={onChange} />
          <NotificationsField value={value} errors={errors} onChange={onChange} />
        </SpaceBetween>
      ) : (
        <Alert type="info">
          This parameter has a policy that this form can&apos;t show. All of its policies stay as
          they are.
        </Alert>
      )}
    </Container>
  );
}
