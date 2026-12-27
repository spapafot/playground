import type { ServiceHelp } from '../topic-help';

export const help: ServiceHelp = {
  documentationUrl: 'https://docs.aws.amazon.com/AmazonECR/latest/userguide/what-is-ecr.html',
  topics: {
    Images: `
      The container images of this repository. An image is identified by its digest, and tags are
      names that point to it. An image without a tag stays until you or a lifecycle policy delete
      it.
    `,
    'Image tag mutability': `
      Immutable refuses a push that would move an existing tag to another image, so a tag always
      means the same image. Mutable lets a push move the tag.

      Exceptions let some tags, such as latest, behave the other way.
    `,
    Encryption: `
      Amazon ECR encrypts the images that it stores, with AES-256 or with an AWS KMS key. The choice
      is made when the repository is created and cannot be changed.
    `,
    'Repository pull counts': `
      How often images of the repository were pulled, from CloudWatch. It shows which repositories
      are still in use.
    `,
  },
};
