import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { AddBlockForm, BlocksTable } from '../components/BlocksTable';
import { ResourceDetailLayout } from '../components/ResourceDetailLayout';
import { useFormFlash } from '../components/use-form-flash';
import { vpcPaths } from '../vpc-paths';
import {
  DESCRIPTION_ERROR,
  type IpVersion,
  MAX_DESCRIPTION_LENGTH,
  RESERVATION_TYPES,
  reservationCidrError,
} from './cidr-reservations';
import { RESERVATION_COLUMNS, RESERVATION_TABLES } from './CidrReservationsTab';
import {
  useCidrReservations,
  useCreateCidrReservation,
  useDeleteCidrReservation,
  useVpcSubnet,
} from './subnets-queries';
import type { CidrReservation, CidrReservationType, SubnetSummary } from './subnet-types';

const FLASH_ID = 'vpc-edit-cidr-reservations';
const FAMILY_LABELS: Readonly<Record<IpVersion, string>> = { ipv4: 'IPv4', ipv6: 'IPv6' };

interface AddReservationFormProps {
  subnetId: string;
  ipVersion: IpVersion;
  subnetCidr: string;
  reservations: readonly CidrReservation[];
  onClose: () => void;
}

function AddReservationForm({
  subnetId,
  ipVersion,
  subnetCidr,
  reservations,
  onClose,
}: AddReservationFormProps) {
  const flash = useFormFlash(FLASH_ID);
  const create = useCreateCidrReservation(subnetId);
  const [reservationType, setReservationType] = useState<CidrReservationType>('prefix');
  const [cidrBlock, setCidrBlock] = useState('');
  const [description, setDescription] = useState('');
  const [showErrors, setShowErrors] = useState(false);
  const cidrError = reservationCidrError(ipVersion, cidrBlock, subnetCidr, reservations);
  const descriptionError =
    description.trim().length > MAX_DESCRIPTION_LENGTH ? DESCRIPTION_ERROR : undefined;

  function submit(): void {
    setShowErrors(true);
    if (cidrError || descriptionError || create.isPending) return;
    create.mutate(
      {
        reservationType,
        cidrBlock: cidrBlock.trim(),
        description: description.trim() || undefined,
      },
      {
        onSuccess: (reservation) => {
          flash.reportSuccess(`CIDR reservation ${reservation.cidrBlock} was created.`);
          onClose();
        },
        onError: (error) => flash.reportFailure(error, 'Failed to create the CIDR reservation'),
      },
    );
  }

  const options = RESERVATION_TYPES.map((option) => ({ ...option }));
  return (
    <AddBlockForm
      label={`Add ${FAMILY_LABELS[ipVersion]} CIDR reservation`}
      isSubmitting={create.isPending}
      onSubmit={submit}
      onCancel={onClose}
    >
      <ColumnLayout columns={3}>
        <FormField label="Reservation type">
          <Select
            ariaLabel="Reservation type"
            options={options}
            selectedOption={options.find((option) => option.value === reservationType) ?? null}
            onChange={({ detail }) =>
              setReservationType(detail.selectedOption.value === 'explicit' ? 'explicit' : 'prefix')
            }
          />
        </FormField>
        <FormField
          label="CIDR block"
          constraintText={`A part of the subnet CIDR block ${subnetCidr}.`}
          errorText={showErrors ? cidrError : undefined}
        >
          <Input value={cidrBlock} onChange={({ detail }) => setCidrBlock(detail.value)} />
        </FormField>
        <FormField
          label="Description - optional"
          errorText={showErrors ? descriptionError : undefined}
        >
          <Input value={description} onChange={({ detail }) => setDescription(detail.value)} />
        </FormField>
      </ColumnLayout>
    </AddBlockForm>
  );
}

interface ReservationsEditorProps {
  subnetId: string;
  ipVersion: IpVersion;
  /** The subnet's block of the family; without one there is nothing to reserve. */
  subnetCidr: string | null;
}

function ReservationsEditor({ subnetId, ipVersion, subnetCidr }: ReservationsEditorProps) {
  const flash = useFormFlash(FLASH_ID);
  const query = useCidrReservations(subnetId);
  const remove = useDeleteCidrReservation(subnetId);
  const [isAdding, setIsAdding] = useState(false);
  const reservations = (query.data ?? []).filter((item) => item.ipVersion === ipVersion);

  function removeReservation(reservation: CidrReservation): void {
    remove.mutate(reservation.reservationId, {
      onSuccess: () =>
        flash.reportSuccess(`CIDR reservation ${reservation.cidrBlock} was removed.`),
      onError: (error) => flash.reportFailure(error, 'Failed to remove the CIDR reservation'),
    });
  }

  return (
    <BlocksTable
      {...RESERVATION_TABLES[ipVersion]}
      blocks={reservations}
      columns={RESERVATION_COLUMNS}
      getKey={(reservation) => reservation.reservationId}
      loading={query.isPending}
      removal={{
        getLabel: (reservation) => `Remove ${reservation.cidrBlock}`,
        onRemove: removeReservation,
        removingKey: remove.isPending ? remove.variables : undefined,
      }}
      actions={
        <Button
          disabled={isAdding || subnetCidr === null}
          disabledReason={subnetCidr === null ? 'The subnet has no IPv6 CIDR block.' : undefined}
          onClick={() => setIsAdding(true)}
        >
          {`Add ${FAMILY_LABELS[ipVersion]} CIDR reservation`}
        </Button>
      }
    >
      {isAdding && subnetCidr !== null && (
        <AddReservationForm
          subnetId={subnetId}
          ipVersion={ipVersion}
          subnetCidr={subnetCidr}
          reservations={reservations}
          onClose={() => setIsAdding(false)}
        />
      )}
    </BlocksTable>
  );
}

/** Every "Save" and "Remove" takes effect at once, so the page ends with "Close". */
function ReservationsPage({ subnet }: { subnet: SubnetSummary }) {
  const navigate = useNavigate();
  const { error, refetch } = useCidrReservations(subnet.subnetId);
  return (
    <SpaceBetween size="l">
      {error && (
        <ResourceErrorAlert
          error={error}
          resourceLabel="CIDR reservations"
          onRetry={() => void refetch()}
        />
      )}
      <ReservationsEditor
        subnetId={subnet.subnetId}
        ipVersion="ipv4"
        subnetCidr={subnet.cidrBlock}
      />
      <ReservationsEditor
        subnetId={subnet.subnetId}
        ipVersion="ipv6"
        subnetCidr={subnet.ipv6CidrBlock}
      />
      <Box float="right">
        <Button
          variant="primary"
          onClick={() => navigate(vpcPaths.subnet(subnet.subnetId, 'cidr-reservations'))}
        >
          Close
        </Button>
      </Box>
    </SpaceBetween>
  );
}

export function EditCidrReservationsPage() {
  const { subnetId = '' } = useParams();
  const subnet = useVpcSubnet(subnetId);
  return (
    <ResourceDetailLayout
      id={subnetId}
      heading={`Edit CIDR reservations (${subnetId})`}
      resourceType="subnet"
      query={subnet}
      listHref={vpcPaths.subnets}
      listTitle="Subnets"
    >
      {(loaded) => <ReservationsPage subnet={loaded} />}
    </ResourceDetailLayout>
  );
}
