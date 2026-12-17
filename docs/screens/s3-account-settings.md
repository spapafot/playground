# Amazon S3: Account and organization settings

Built without a capture: the pages follow the console's S3 conventions (`s3.md`) and the labels of the S3 user guide.

| Screen                            | Playground path                         | API                  |
| --------------------------------- | --------------------------------------- | -------------------- |
| Account and organization settings | `/s3/settings`                          | GetPublicAccessBlock |
| Edit Block Public Access          | `/s3/settings/public_access_block/edit` | PutPublicAccessBlock |

- The page has one container, "Block Public Access settings for this account", with read-only checkboxes and "Edit".
- The edit page has the same checkboxes. "Block all public access" turns on and locks the four settings below it. "Save changes" asks to type "confirm".
- **Left out:** the organization-level settings, which S3 reads from AWS Organizations policies.

## Emulator behaviour

- An account that never set the block answers 404 NoSuchPublicAccessBlockConfiguration. The API reads that as four settings that are off.
- The account's settings apply to access point policies too: a public policy is refused with 403 AccessDenied.
