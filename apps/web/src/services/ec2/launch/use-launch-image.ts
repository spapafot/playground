import type { ApiError } from '../../../api/client';
import { isNotFound } from '../../../api/client';
import { isDisabledImage } from '../images/ami-rules';
import { useImage, useImages } from '../images/images-queries';
import type { ImageSummary } from '../images/images-types';

const AMI_ID_PREFIX = 'ami-';

export interface LaunchImage {
  image: ImageSummary | undefined;
  /** True once the AMI is found or known to be missing, and at once without an ID. */
  isReady: boolean;
  error: ApiError | null;
}

/**
 * The AMI of an ID: one of the public AMIs that every launch form loads, else a request of its own
 * for the account's own and the shared ones. A template can also name a Systems Manager parameter,
 * which has no AMI to look up.
 */
export function useLaunchImage(imageId: string | null | undefined): LaunchImage {
  const images = useImages('public');
  const listed = images.data?.find((image) => image.imageId === imageId);
  const needsLookup =
    Boolean(imageId?.startsWith(AMI_ID_PREFIX)) && !images.isPending && listed === undefined;
  const lookup = useImage(imageId ?? '', { enabled: needsLookup });
  return {
    image: listed ?? (needsLookup ? lookup.data : undefined),
    isReady: !imageId || !(needsLookup ? lookup.isPending : images.isPending),
    error: needsLookup ? lookup.error : null,
  };
}

function unknownImageText(imageId: string): string {
  return `The AMI ${imageId} does not exist in this Region, or you have no permission to use it. Select another AMI.`;
}

function disabledImageText(imageId: string): string {
  return `The AMI ${imageId} is disabled, so it can't launch instances. Enable it on the AMIs page or select another AMI.`;
}

/** Why a form can't launch from the AMI of an ID, or null. */
export function imageProblemText(
  imageId: string | null,
  { image, error }: Pick<LaunchImage, 'image' | 'error'>,
): string | null {
  if (!imageId) return null;
  if (image) return isDisabledImage(image) ? disabledImageText(imageId) : null;
  if (!error) return null;
  return isNotFound(error)
    ? unknownImageText(imageId)
    : `The AMI ${imageId} could not be loaded: ${error.message}`;
}

/** The AMI of a link that a form starts with: none when it is disabled. */
export function linkedImageOf({ image }: LaunchImage): ImageSummary | undefined {
  return image && !isDisabledImage(image) ? image : undefined;
}

/** The same for the ?imageId= of a link, which names an AMI and never a parameter. */
export function linkedImageProblemText(
  imageId: string | null,
  launchImage: LaunchImage,
): string | null {
  if (!imageId || !launchImage.isReady || linkedImageOf(launchImage)) return null;
  return imageProblemText(imageId, launchImage) ?? unknownImageText(imageId);
}
