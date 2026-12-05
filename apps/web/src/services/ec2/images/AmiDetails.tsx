import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';

import { CopyableValue } from '../../../components/CopyableValue';
import { Ec2StateIndicator } from '../components/Ec2StateIndicator';
import { formatDetailDate, formatValue, MISSING_VALUE } from '../ec2-format';
import { yesNo } from '../volumes/volume-format';
import type { ImageBlockDevice, ImageSummary } from './images-types';

const DETAIL_COLUMNS = 4;

/** The console's Block devices value: "/dev/xvda=snap-0abc:8:true:gp3". */
export function blockDeviceText(device: ImageBlockDevice): string {
  const name = device.deviceName ?? MISSING_VALUE;
  if (!device.snapshotId && device.volumeSizeGiB === null) {
    return device.virtualName ? `${name}=${device.virtualName}` : name;
  }
  const parts = [
    device.snapshotId ?? '',
    device.volumeSizeGiB ?? '',
    device.deleteOnTermination ?? '',
    device.volumeType ?? '',
  ];
  return `${name}=${parts.join(':')}`;
}

export function blockDevicesText(image: ImageSummary): string {
  return image.blockDevices.length > 0
    ? image.blockDevices.map(blockDeviceText).join(', ')
    : MISSING_VALUE;
}

export function visibilityLabel(image: ImageSummary): string {
  return image.public ? 'Public' : 'Private';
}

/** The AMI's key-values, shared by the split panel and the detail page. */
export function AmiDetails({ image }: { image: ImageSummary }) {
  return (
    <KeyValuePairs
      columns={DETAIL_COLUMNS}
      items={[
        { label: 'AMI ID', value: <CopyableValue label="AMI ID" value={image.imageId} /> },
        { label: 'AMI name', value: formatValue(image.name) },
        { label: 'Owner account ID', value: formatValue(image.ownerId) },
        { label: 'Source', value: formatValue(image.imageLocation) },
        { label: 'Description', value: formatValue(image.description) },
        { label: 'Platform details', value: formatValue(image.platformDetails) },
        { label: 'Architecture', value: formatValue(image.architecture) },
        { label: 'Usage operation', value: formatValue(image.usageOperation) },
        { label: 'Status', value: <Ec2StateIndicator state={image.state} /> },
        { label: 'Creation date', value: formatDetailDate(image.creationDate) },
        { label: 'Visibility', value: visibilityLabel(image) },
        { label: 'Image type', value: formatValue(image.imageType) },
        { label: 'Root device name', value: formatValue(image.rootDeviceName) },
        { label: 'Root device type', value: formatValue(image.rootDeviceType) },
        { label: 'Virtualization type', value: formatValue(image.virtualizationType) },
        { label: 'Boot mode', value: formatValue(image.bootMode) },
        { label: 'ENA enabled', value: yesNo(image.enaSupport) },
        { label: 'Block devices', value: blockDevicesText(image) },
        { label: 'Deregistration protection', value: formatValue(image.deregistrationProtection) },
        { label: 'Deprecation time', value: formatDetailDate(image.deprecationTime) },
      ]}
    />
  );
}
