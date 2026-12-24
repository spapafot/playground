# Amazon S3: file systems (S3 Files)

Built without a capture: the pages follow the console's S3 conventions (`s3.md`) and the labels of the S3 user guide.

## Screens

| Screen                  | Playground path                                         | API                                                                  |
| ----------------------- | ------------------------------------------------------- | -------------------------------------------------------------------- |
| File systems            | `/s3/file-systems`                                      | ListFileSystems                                                      |
| Bucket, "File systems"  | `/s3/buckets/<bucket>?tab=file-systems`                 | ListFileSystems with the bucket                                      |
| Create file system      | `/s3/file-systems/create`                               | CreateFileSystem, CreateAccessPoint, CreateMountTarget               |
| File system page        | `/s3/file-systems/<id>`                                 | GetFileSystem, access points, mount targets, synchronization, policy |
| Create access point     | `/s3/file-systems/<id>/access-points/create`            | CreateAccessPoint                                                    |
| Access point page       | `/s3/file-systems/<id>/access-points/<access point id>` | GetAccessPoint, TagResource, UntagResource, DeleteAccessPoint        |
| Edit file system policy | `/s3/file-systems/<id>/policy/edit`                     | PutFileSystemPolicy                                                  |

- **List:** columns "File system ID", "Name", "Status", "Bucket", "Creation date". Buttons "Copy ARN", "Delete" and the primary "Create file system". The bucket tab leaves out "Bucket" and fills in the bucket on the create page. On a bucket without versioning, the tab shows the warning "Bucket "<bucket>" doesn't have Bucket Versioning enabled" ("A file system needs a bucket with Bucket Versioning enabled.") with "Enable Bucket Versioning", as replication does (built without a capture).
- **Create file system:** "S3 bucket or prefix" with "Browse S3", "File system name - optional" (the tag "Name"), "Virtual Private Cloud (VPC)" with the default VPC chosen, "IAM role" and "Tags - optional". While the name is set, a "Name" tag row is refused (built without a capture): "The name above sets the Name tag. Remove this tag or clear the name." The access point form does the same. As in the console, it creates one access point and one mount target in each Availability Zone of the VPC. When one of these fails, the file system stays and a warning names the reason.
- **Overview tab:** status, name, creation date, bucket, prefix, encryption, ARN and role, then "Attach to an EC2 instance" with the mount commands.
- **Access points tab:** columns "Access point ID", "Name", "Status", "Root directory path", "POSIX user". "Create access point" has "Details", "POSIX user - optional" (User ID, Group ID, Secondary group IDs), "Root directory creation permissions - optional" (Owner user ID, Owner group ID, Permissions) and tags. Access points can't be edited.
- **Access point page:** built without a capture. The ID in the access points table opens it. "Details" (Access point ID, Name, Status, File system, ARN, Owner ID, Client token), "POSIX user" (User ID, Group ID, Secondary group IDs), "Root directory" (Root directory path, Owner user ID, Owner group ID, Permissions) and "Tags" with "Manage tags". "Delete" asks for "confirm". Nothing else can change after an access point is created.
- **Mount targets tab:** columns "Mount target ID", "Status", "Availability Zone ID", "Subnet ID", "IP address", "Network interface ID", "Security groups". "Edit" changes the security groups.
- **Synchronization tab:** "Import data rules" (up to 10, one of them for the whole file system), with the hint "You can add up to 10 rules." under the rules and "Expiration data rules". Until rules are saved it shows the service's defaults: files under 128 KiB on the first directory access, 30 days.
- **Permissions tab:** "File system policy". **Tags tab:** the tags of the file system.
- **Delete** asks for the word "confirm". It removes the access points and mount targets first; the bucket stays.

## Emulator behaviour

- The bucket must have versioning enabled, otherwise CreateFileSystem answers 400. A prefix must end with a slash.
- The role is not checked: an ARN of a role that doesn't exist works.
- A file system or access point ID that doesn't have the form of one (such as a mistyped URL) answers 400 ValidationException, as in AWS. The API turns it into 404, so the page shows that the resource doesn't exist.
- A file system, an access point and a mount target are "creating" for about a second, then "available". The pages refresh until then.
- An EC2 instance of the emulator can mount the file system with `mount -t s3files`. Files written there appear as objects of the bucket.
- An empty tag list answers 400, so it is left out.
- GetSynchronizationConfiguration answers 404 until the first rules are saved. The first save takes no version number, every later one the current number, otherwise 409. The page sends the number it was opened with, so rules saved elsewhere are not replaced. "Edit" of a mount target's security groups adds and removes only the groups that the user changed.
- A second mount target in the same Availability Zone answers 409.
- GetAccessPoint adds the tags and the client token to what ListAccessPoints returns. Tags on access points can be added and removed.
- A file system with mount targets can't be deleted (409), with or without `forceDelete`. One with access points can only be deleted with `forceDelete`.
