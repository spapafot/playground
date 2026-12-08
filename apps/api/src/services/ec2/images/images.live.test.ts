import { expect, it } from 'vitest';
import { describeLive, liveApp } from '../../../test/live-emulator.js';
import type { ImageSummary } from './images-service.js';

const app = liveApp();
const ACCOUNT_ID = '000000000000';

async function listImages(scope: string): Promise<ImageSummary[]> {
  const response = await app.request(`/api/ec2/images?scope=${scope}`);
  expect(response.status).toBe(200);
  return ((await response.json()) as { images: ImageSummary[] }).images;
}

describeLive('EC2 images against the emulator', () => {
  it('should list the public Amazon AMIs, x86 and Arm', async () => {
    const images = await listImages('public');

    // Recorded in docs/screens/ec2-ebs-images.md "Emulator behaviour"
    console.info(`public images: ${images.length}`);
    expect(images.length).toBeGreaterThan(0);
    expect(images.every((image) => image.public)).toBe(true);
    const architectures = new Set(images.map((image) => image.architecture));
    expect(architectures).toEqual(new Set(['x86_64', 'arm64']));
    const al2023 = images.find(
      (image) => image.architecture === 'x86_64' && image.name?.startsWith('al2023-ami-2023'),
    );
    expect(al2023).toMatchObject({
      ownerAlias: 'amazon',
      rootDeviceType: 'ebs',
      state: 'available',
    });
  });

  it('should list only images the account owns under self', async () => {
    // Release 1.0.1111 can create images (CreateImage), so the list may hold some
    const images = await listImages('self');

    expect(images.every((image) => image.ownerId === ACCOUNT_ID)).toBe(true);
  });

  it('should answer one image by ID and 404 for an unknown one', async () => {
    const [first] = await listImages('public');

    const found = await app.request(`/api/ec2/images/${first?.imageId}`);
    const missing = await app.request('/api/ec2/images/ami-0000000000000ffff');

    expect(found.status).toBe(200);
    expect(((await found.json()) as { image: ImageSummary }).image.imageId).toBe(first?.imageId);
    expect(missing.status).toBe(404);
  });
});
