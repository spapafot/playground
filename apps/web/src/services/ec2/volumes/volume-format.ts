import type { StatusIndicatorProps } from '@cloudscape-design/components/status-indicator';

import { MISSING_VALUE } from '../ec2-format';
import type { VolumeAttachmentSummary, VolumeSummary } from './volumes-types';

// The root device of a stopped or terminated instance can be detached safely
const DETACHABLE_ROOT_INSTANCE_STATES = new Set(['stopped', 'terminated']);
/** The console's recommended data volume devices, /dev/sdf to /dev/sdp. */
const DATA_DEVICE_LETTERS = 'fghijklmnop';

const STATUS_CHECKS: Readonly<Record<string, { label: string; type: StatusIndicatorProps.Type }>> =
  {
    ok: { label: 'Okay', type: 'success' },
    warning: { label: 'Warning', type: 'warning' },
    impaired: { label: 'Impaired', type: 'error' },
    'insufficient-data': { label: 'Insufficient data', type: 'info' },
  };

export function yesNo(value: boolean): string {
  return value ? 'Yes' : 'No';
}

export function encryptionLabel(encrypted: boolean): string {
  return encrypted ? 'Encrypted' : 'Not encrypted';
}

/** "vol-0abc (data)", or the ID alone without a Name tag. */
export function resourceTitle(id: string, name: string | null): string {
  return name ? `${id} (${name})` : id;
}

export function statusCheckOf(
  status: string | null | undefined,
): { label: string; type: StatusIndicatorProps.Type } | null {
  return status ? (STATUS_CHECKS[status] ?? { label: status, type: 'info' }) : null;
}

/** The console's "Attached resources": "i-0abc (web): /dev/sdf (attached)". */
export function attachmentText(attachment: VolumeAttachmentSummary): string {
  const instance = attachment.instanceName
    ? `${attachment.instanceId} (${attachment.instanceName})`
    : attachment.instanceId;
  return `${instance}: ${attachment.device ?? MISSING_VALUE} (${attachment.state ?? MISSING_VALUE})`;
}

export function isAttachedToTerminatedInstance(volume: VolumeSummary): boolean {
  return volume.attachments.some((attachment) => attachment.instanceState === 'terminated');
}

/**
 * The emulator lets the root volume of a running instance go and leaves the instance without
 * block devices, so the root device can only be detached once the instance is stopped or gone.
 */
export function canDetach(attachment: VolumeAttachmentSummary): boolean {
  return (
    !attachment.isRootDevice || DETACHABLE_ROOT_INSTANCE_STATES.has(attachment.instanceState ?? '')
  );
}

/** The first of /dev/sdf to /dev/sdp that the instance does not use as sdX or xvdX. */
export function nextDeviceName(usedDeviceNames: readonly string[]): string {
  const used = new Set(usedDeviceNames);
  const letter = [...DATA_DEVICE_LETTERS].find(
    (candidate) => !used.has(`/dev/sd${candidate}`) && !used.has(`/dev/xvd${candidate}`),
  );
  return `/dev/sd${letter ?? DATA_DEVICE_LETTERS.at(-1)}`;
}
