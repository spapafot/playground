# EC2 EBS, images and settings screen specs

Volumes, Snapshots, AMIs, AMI Catalog and Settings of the EC2 service. Shared chrome, routes and the capture list are in `ec2.md`. Labels are verbatim from the real console unless marked "(convention)": that text was not in a capture and follows console conventions or the EC2 API.

Captures used (saved console pages of 2026-11-14, content in the `srcdoc` of the page's React iframe):

- `Volumes` (7:21:35 PM): empty list, the hidden row menu that mirrors Actions, the split panel with nothing selected.
- `Create volume` (7:22:03 PM), `Create snapshot` (7:22:26 PM), `Snapshots` (7:22:38 PM, empty).
- `AMI Catalog` (7:21:13 PM; its iframe is `instance-lx-react-frame`), `Settings` (7:29:20 PM, Data protection and security tab).
- An older set of saved pages (`ec2/03-06`) has the same labels.

Not captured (built from console conventions):

- Populated Volumes and Snapshots lists, their split panels with a row selected, and every volume and snapshot detail page.
- The Volume type option list, the constraint texts of every type except gp3, and Multi-Attach.
- Modify volume, Attach volume, Detach / Force detach and Delete dialogs, Copy snapshot, the Instance branch of Create snapshot.
- The AMIs page (list, scope select, columns, split panel, Actions menu) and the AMI detail page.
- Copy AMI, Edit AMI permissions and the Deregister AMI dialog (2026-12-08).
- The AMI Catalog's My AMIs tab content and the card selection state.
- Every Settings tab except Data protection and security, and every Manage dialog.
- Flash texts, not-found states and empty states other than the captured ones.

Capture values that are account data (AMI IDs of the capture Region, the Region name, dates) are not copied; Playground shows the emulator's values.

## Volumes (`/ec2/volumes`, captured empty)

- Full-page table, header h1 `Volumes` with counter `(n)` and Info. Under it "Last updated" / "less than a minute ago" is left out (the refresh button is enough).
- Header buttons in order: refresh (aria "Refresh volumes"), `Recycle Bin` (opens the bin with the volumes), `Actions`, primary `Create volume`. `Saved filter sets` is left out.
- PropertyFilter, placeholder `Search`. Pagination and Preferences (page size, wrap lines, column visibility).
- Multi selection. Columns, in the captured order: Name, Volume ID, Type, Size, IOPS, Throughput, Owner ID, Snapshot ID, Source volume ID, Created, Availability Zone, Volume state, Alarm status, Attached resources, Status check, Initialization state, Encryption, KMS key ID, KMS key alias, Fast snapshot restored, Multi-Attach enabled, Managed, Operator.
  - A long name is cut at 300 pixels; `Wrap lines` in Preferences shows all of it (convention).
  - Visible by default: Name to Throughput, Snapshot ID, Created, Availability Zone, Volume state, Attached resources, Status check, Encryption. The others are in Preferences (convention).
  - Formats (convention): Size `8 GiB`; IOPS and Throughput numbers or `-`; Created `2026/11/14 19:57 GMT+2`; Volume state with `Ec2StateIndicator` (`Available`, `In-use`, `Creating`); Encryption `Encrypted` / `Not encrypted`; Fast snapshot restored and Multi-Attach enabled `Yes` / `No`; Managed `true` / `false`; Status check `Okay` / `Warning` / `Impaired` / `Insufficient data` from DescribeVolumeStatus.
  - Attached resources: `<instance id> (<name>): <device> (<attachment state>)`, one line per attachment, the instance ID a link; without a Name tag `<instance id>: <device> (<state>)`.
  - Alarm status, Initialization state, KMS key ID and KMS key alias show `-`: the emulator has no EBS alarms or initialization data and returns no KMS key.
- A volume attached to a terminated instance gets a warning under its attachment: `Attached to a terminated instance` (Playground). The emulator leaves root volumes `in-use` on terminated instances; Detach volume and then Delete volume clean them up.
- Empty state, verbatim: `You currently have no volumes in this region`, button `Create volume`.
- The list polls every second while a volume is `creating` or `deleting`, or an attachment is `attaching` or `detaching`.
- **Actions** (the captured grouping; items that need one volume are disabled otherwise):
  - `Create volume`; `Modify volume`; `Copy volume`; `Delete volume`
  - **Attachment**: `Attach volume` (available volumes), `Detach volume`, `Force detach volume` (in-use volumes). Both detach items are disabled for the root device of an instance that is not stopped or terminated: the emulator accepts it and leaves the instance without block devices.
  - **Fault tolerance**: `Create snapshot` (opens Create snapshot with the volume preselected).
  - **Settings**: `Manage tags`, `Manage auto-enabled I/O`.
  - Left out: Create snapshot lifecycle policy (Data Lifecycle Manager, a separate service), Share volume (needs a second account) and the Resilience testing group (Fault Injection Service, a separate service).
- **Split panel**, nothing selected (captured): h2 `Fault tolerance for all volumes in this Region`; h3 `Snapshot summary`; "Snapshots to back up volumes can be manually created, or created through automation such as Amazon Data Lifecycle Manager, AWS Backup, custom scripts, or third-party tools."; `Volumes backed up in the last 24 hours / Total # volumes` = `x / y`, where x counts the listed volumes with an own snapshot started in the last 24 hours (DescribeSnapshots, Owned by me). The `Data Lifecycle Manager default policy for EBS Snapshots status` row is left out (no Lifecycle Manager).
- **Split panel**, one volume selected (convention): header `<volume id> (<name>)`; tabs Details, Status checks, Tags. Monitoring is left out (no EBS metrics).
  - Details: Volume ID, Size, Type, Volume status, AWS Compute Optimizer finding is left out; Volume state, IOPS, Throughput, Encryption, KMS key ID, KMS key alias, Snapshot, Availability Zone, Created, Multi-Attach enabled, Attached resources, Fast snapshot restored, Outposts ARN is left out, Managed.
  - Status checks: Volume status, I/O status (`io-enabled`), I/O performance (`io-performance`), from DescribeVolumeStatus, and Auto-enabled I/O (Yes / No).
  - Tags: Key / Value table with `Manage tags`.

### Delete volume (convention)

- Modal `Delete volume` (`Delete volumes` for several): "Are you sure you want to delete the following volume(s)?" with the IDs, field `To confirm deletion, type delete in the field.`, buttons `Cancel` / `Delete`. Flash `Successfully deleted volume <id>.` An attached volume fails with the emulator's `VolumeInUse` message ("Volume ... is currently attached to ...") in a red flash.

### Detach volume and Force detach volume (convention)

- Modal `Detach volume`: "Are you sure you want to detach this volume?" with `<volume id> (<name>)` and the instance; buttons `Cancel` / `Detach`.
- Modal `Force detach volume`: the same with the warning "Force detaching a volume can lead to data loss or a corrupted file system. Use this option only as a last resort to detach a volume from a failed instance, or if you are detaching a volume with the intention of deleting it." and the button `Force detach`.
- Flash `Successfully detached volume <id>.` When the volume is not detached, the dialog stays open and shows the error inside. `Manage auto-enabled I/O` and the dialogs of the snapshot settings and of archiving do the same.

## Create volume (`/ec2/volumes/create`, captured)

- h1 `Create volume` + Info, description "Create an Amazon EBS volume to attach to any EC2 instance in the same Availability Zone."
- Container `Volume settings`:
  - `Volume type` + Info, select, default `General Purpose SSD (gp3)`. Options (convention): `General Purpose SSD (gp3)`, `General Purpose SSD (gp2)`, `Provisioned IOPS SSD (io1)`, `Provisioned IOPS SSD (io2)`, `Cold HDD (sc1)`, `Throughput Optimized HDD (st1)`, `Magnetic (standard)`.
  - `Size (GiB)` + Info, default 100. Constraint per type (gp3 captured, the rest convention): gp3 `Min: 1 GiB, Max: 65536 GiB.`; gp2 and standard 1-16384 and 1-1024; io1 4-16384; io2 4-65536; st1 and sc1 125-16384.
  - `IOPS` + Info. gp3 default 3000, `Min: 3000 IOPS, Max: 80000 IOPS.` (captured); io1 100-64000 and io2 100-256000, default 3000 (convention); gp2 read-only, `Baseline of 3 IOPS per GiB with a minimum of 100 IOPS, burstable to 3000 IOPS.` with the computed value (convention); st1, sc1 and standard `Not applicable` (convention).
  - `Throughput (MiB/s)` + Info: gp3 only, default 125, `Min: 125 MiB, Max: 2000 MiB. Baseline: 125 MiB/s.` (captured); `Not applicable` for the other types (convention).
  - `Availability Zone` + Info: the emulator's zones (`AvailabilityZoneSelect`), default the first zone. The capture shows `<zone id> (<zone name>)`; Playground's shared select shows the name with the ID as a tag.
  - `Snapshot ID - optional` + Info (options built without a capture): select, first option `Don't create volume from a snapshot` (default), then your own completed snapshots in the standard tier, or restored for a while, as `<id> (<name>)` with the size. `?snapshotId=` preselects one. Choosing a snapshot sets the size to the snapshot's, which is also the smallest one: "The size must be at least the snapshot size of <n> GiB." An encrypted snapshot checks and disables `Encrypt this volume`: "A volume from an encrypted snapshot is always encrypted." An unknown or archived `?snapshotId=`: "You have no completed snapshot <id> in the standard tier. Choose another one."
  - `Amazon EBS Multi-Attach` (convention, io1 and io2 only): checkbox `Enable Multi-Attach`.
  - `Encryption` + Info: "Use Amazon EBS encryption as an encryption solution for your EBS resources associated with your EC2 instances."; checkbox `Encrypt this volume`, checked and disabled when encryption by default is on (GetEbsEncryptionByDefault), as the console does (convention).
- Container `Tags - optional` + Info: "A tag is a label that you assign to an AWS resource. Each tag consists of a key and an optional value. You can use tags to search and filter your resources or track your AWS costs."; "No tags associated with the resource."; `Add new tag`; "You can add up to 50 tags." (`TagsEditor`).
- The `Snapshot summary` container is left out (Data Lifecycle Manager).
- Buttons `Cancel` / `Create volume`. Flash (convention): `Successfully created volume <id>.`; the page returns to the list.
- Errors (convention): "Enter a size from <min> to <max> GiB.", "Enter IOPS from <min> to <max>.", "Enter a throughput from 125 to 2000 MiB/s.", "A volume of <n> GiB can have at most <n> IOPS (<ratio> per GiB)." (gp3 500, io1 50, io2 1000; a small gp3 volume can have 3000, and its message names no ratio), "With <n> IOPS, the throughput can be at most <n> MiB/s (0.25 per IOPS).", "Choose an Availability Zone."

## Modify volume (`/ec2/volumes/:volumeId/modify`, convention)

- h1 `Modify volume` + Info, description "Modify the volume type, size, and performance of an EBS volume." Container `Volume details`: `Volume ID` (read-only), then `Volume type`, `Size (GiB)`, `IOPS`, `Throughput (MiB/s)` with the Create volume constraints. Size can only grow ("The new size must be at least the current size of <n> GiB.").
- Buttons `Cancel` / `Modify`. Disabled until something changed. Flash `Successfully modified volume <id>.`; the page returns to the volume.
- The volume page then shows the modification from DescribeVolumesModifications: `Volume modification` with `Modification state` (Modifying, Optimizing, Completed), a progress bar with `Progress`, `Original` and `Target` values, `Start time` and `End time`.

## Attach volume (`/ec2/volumes/attach?volumeId=&instanceId=`, convention)

- `attachVolumePath({ volumeId, instanceId })` from `volumes-routes.ts` builds the link; the instance Actions menu links here with `?instanceId=`.
- h1 `Attach volume` + Info, description "Attach a volume to an instance to use it as you would a regular physical hard disk drive." Container `Basic details`:
  - `Volume ID`: the available volumes (in the instance's zone once an instance is chosen first).
  - `Availability Zone`: the volume's zone, read-only.
  - `Instance`: "Only instances in the same Availability Zone as the selected volume are displayed."; running and stopped instances of that zone, `<instance id> (<name>) (<state>)`.
  - `Device name`: "Recommended device names for Linux: /dev/sda1 for root volume. /dev/sd[f-p] for data volumes."; prefilled with the first free `/dev/sd[f-p]`.
- Buttons `Cancel` / `Attach volume`. Flash `Successfully attached volume <id> to instance <id>.`; the page returns to the volume.

## Copy volume (`/ec2/volumes/:volumeId/copy`, built without a capture)

- h1 `Copy volume` + Info, description "Create a volume with the same data in the same Availability Zone." Container `Volume settings`: `Source volume` and `Availability Zone` (read-only), then the Create volume fields with the source's values. The size starts from the source's: "The size must be at least the source volume size of <n> GiB." `Encrypt this volume` is checked and disabled for an encrypted source ("The copy of an encrypted volume is always encrypted.") or with encryption by default. `Tags - optional`.
- Buttons `Cancel` / `Copy volume`. Flash `Successfully copied volume <source> to <copy>.`; the page returns to the list.

## Manage auto-enabled I/O (built without a capture)

- Modal with the toggle `Auto-enable volume I/O`, "EBS stops I/O to a volume when its data may be inconsistent. With auto-enabled I/O, it turns I/O of <volume> on again by itself.", and the note "The emulator stores this setting, but it never stops the I/O of a volume, so the setting has no effect here." `Cancel` / `Save changes`. Flash `Successfully updated auto-enabled I/O of volume <id>.`

## Volume detail (`/ec2/volumes/:volumeId`, convention)

- h1 `<volume id> (<name>)` (the ID alone without a Name tag), refresh, `Actions` with the list's items.
- Containers: `Details` (the split panel's key-values), the modification container when there is one, tabs `Status checks` and `Tags`. Polls like the list. Not found: "Volume not found" with a link back to Volumes.

## Snapshots (`/ec2/snapshots`, captured empty)

- Header h1 `Snapshots` + Info, counter `(n)`. Buttons: refresh, `Recycle Bin` (opens the bin with the snapshots), `Actions`, primary `Create snapshot`.
- `Snapshot scope` select, default `Owned by me`; `Public snapshots` (convention) lists the snapshots owned by `amazon`: the emulator's AMI snapshots.
- PropertyFilter placeholder `Search`, pagination, Preferences.
- Columns (captured order): Name, Snapshot ID, Full snapshot size, Volume size, Description, Storage tier, Snapshot status, Started, Progress, Encryption, KMS key ID, KMS key alias, Availability Zone (Local Zone), Outposts ARN. The last four are hidden by default and show `-` (the emulator returns none of them).
  - Formats (convention): sizes `8 GiB`; Storage tier `Standard` / `Archive`; Snapshot status `Completed` / `Pending` / `Error`; Started as the list date; Progress `Available (100%)` when completed, else `Pending (n%)`.
- Empty state, verbatim: `You currently have no snapshots in this Region.` with `Create snapshot`.
- Polls every second while a snapshot is `pending`.
- **Actions** (captured order): `Create snapshot`, `Create volume from snapshot`, `Create image from snapshot`, `Copy snapshot`, `Delete snapshot`, `Manage tags`; group **Snapshot settings**: `Modify permissions`, `Manage fast snapshot restore`, `Manage snapshot lock`; group **Archiving**: `Archive snapshot`, `Restore snapshot from archive` (`Change restore period` while a temporary restore runs). Everything but Create and Copy is disabled for snapshots of another owner (Public snapshots). An archived snapshot offers no volume, AMI or fast restore until it is restored.
  - Left out: Launch copy duration calculator (an estimate from AWS's own copy history).
- **Split panel**, nothing selected, verbatim: `Select a snapshot above.` One selected (convention): header `<snapshot id> (<name>)`, tabs Details, Storage tier and Tags. Details: Snapshot ID, Owner, Description, Volume, Volume size, Full snapshot size, Snapshot status, Progress, Started, Completed, Storage tier, Encryption, KMS key ID.

### Delete snapshot (convention)

- Modal `Delete snapshot` (`Delete snapshots`): "Are you sure that you want to delete the following snapshot(s)?" with the IDs, `To confirm deletion, type delete in the field.`, `Cancel` / `Delete`. Flash `Successfully deleted snapshot <id>.`

## Create snapshot (`/ec2/snapshots/create?volumeId=`, captured)

- h1 `Create snapshot` + Info, description "Create a point-in-time snapshot of an EBS volume and use it as a baseline for new volumes or for data backup. You can create snapshots from an individual volume, or you can create multi-volume snapshots from all of the volumes attached to an instance."
- Container `Source`: `Resource type` + Info radios `Volume` ("Create a snapshot from a specific volume.", default) / `Instance` ("Create multi-volume snapshots from an instance.").
  - Volume: `Volume ID` "The volume from which to create the snapshot.", select placeholder `Select a volume` (own volumes, `<id> (<name>)`). `?volumeId=` preselects one.
  - Instance (convention): `Instance ID` "The instance from which to create the snapshots.", select `Select an instance` (running and stopped instances); checkbox `Exclude root volume` ("Exclude the root volume from the multi-volume snapshot set."); checkbox `Copy tags from source volume` ("Copy the tags from the source volumes to the snapshots.").
- Container `Snapshot details`: `Description` "Add a description for your snapshot.", constraint "255 characters maximum".
- Container `Tags` + Info: the same tag block as Create volume.
- Buttons `Cancel` / `Create snapshot`. Flash (convention) `Successfully created snapshot <id>.` or `Successfully created snapshots <ids>.`; the page returns to the list.

## Copy snapshot (`/ec2/snapshots/:snapshotId/copy`, convention)

- h1 `Copy snapshot` + Info, description "Copy a snapshot to the same Region or to another Region." Container `Snapshot details`: `Source snapshot` (read-only), `Description` (default `[Copied <id> from us-east-1] <description>`, 255 characters maximum), `Destination Region` (read-only `us-east-1`: the emulator has one Region).
- `Encryption`: checkbox `Encrypt this snapshot`, checked and disabled when the source is encrypted.
- `Tags - optional`. Buttons `Cancel` / `Copy snapshot`. Flash `Successfully copied snapshot <source> to <copy>.`

## Snapshot detail (`/ec2/snapshots/:snapshotId`, convention)

- h1 `<snapshot id> (<name>)`, refresh, `Actions` with the list's items. `Details` container, then for your own snapshots the tabs (built without a capture; a public snapshot shows only the tags):
  - `Snapshot settings`: containers `Permissions` (Sharing: Private / Private, shared with accounts / Public; Shared accounts; button `Modify permissions`), `Fast snapshot restore` (one state per Availability Zone, or "Fast snapshot restore is not enabled in any Availability Zone."; button `Manage fast snapshot restore`), `Snapshot lock` (Lock state, Lock duration, Cooling-off period ends on, Lock expires on; button `Manage snapshot lock`).
  - `Storage tier`: Storage tier, Last tiering operation status, Tiering progress, Tiering started on, Archived on, Temporary restore ends on, Status details. Polls while the snapshot moves.
  - `Tags`: table with `Manage tags`.

## Create image from snapshot (`/ec2/snapshots/:snapshotId/create-image`, built without a capture)

- h1 `Create image from snapshot` + Info. Container `Image settings`: `Image name` (the AMI name rules; a taken name: "An AMI with this name already exists."), `Description - optional`, `Architecture` (x86_64, arm64), `Root device name` (default `/dev/sda1`: "Enter a device name such as /dev/sda1 or /dev/xvda."), `Virtualization type` (read-only `Hardware-assisted virtualization`), `Boot mode` (`Use default`, Legacy BIOS, UEFI, UEFI preferred; an arm64 AMI refuses Legacy BIOS). Container `Block device mappings`: the root volume's type, size (at least the snapshot's), IOPS and throughput, checkbox `Delete on termination` (on). `Tags - optional`.
- Buttons `Cancel` / `Create image`. Flash `Successfully created AMI <id> from snapshot <id>.`; the page opens the AMI.

## Modify permissions (`/ec2/snapshots/:snapshotId/permissions`, built without a capture)

- h1 `Modify permissions` + Info. Container `Snapshot permissions`: `Sharing options` radios `Private` / `Public`. Public is disabled for an encrypted snapshot ("An encrypted snapshot cannot be public.") and while the EC2 settings block public access. Container `Shared accounts (n)`: rows of `AWS account ID` (12 digits, no duplicates), `Add account ID`, `Remove`.
- Buttons `Cancel` / `Modify permissions`. Flash `Successfully updated the permissions of snapshot <id>.`; the page returns to the snapshot. A save sends only what the user changed since the page loaded, so it never undoes a change made elsewhere. When the removals were saved and the additions failed, the error says so.

## Snapshot settings and archiving modals (built without a capture)

- `Manage fast snapshot restore`: a checkbox per Availability Zone with its state. `Cancel` / `Save changes`, which sends only the zones that the user changed.
- `Manage snapshot lock`: `Lock mode` radios `Governance mode` / `Compliance mode`; `Lock ends` radios `After a number of days` (`Lock duration (days)`, 1-36500) / `On a date` (`Expiration date`, UTC); for a new compliance lock `Cooling-off period (hours) - optional` (1-72) and a warning whose checkbox must be checked: "I understand that nobody can unlock or delete this snapshot from the end of the cooling-off period until the lock expires." A locked snapshot shows its lock and `Unlock snapshot`, unless a compliance lock is past its cooling-off period: "The cooling-off period is over, so the lock can only be made longer." Buttons `Cancel` / `Lock snapshot` (`Save lock settings`).
- `Archive snapshot`: "Archiving turns <snapshot> into a full snapshot in the archive tier. You must restore it before you can create volumes from it."
- `Restore snapshot from archive` / `Change restore period` (while a temporary restore lasts): `Restore type` radios `Temporary` (`Restore period (days)`, 1-180) / `Permanent`.

## AMIs (`/ec2/amis`, convention)

- Header h1 `Amazon Machine Images (AMIs)` + Info, counter `(n)`. Buttons: refresh, `Recycle Bin` (to `/ec2/recycle-bin?type=EC2_IMAGE`), `Actions`, primary `Launch instance from AMI` (disabled until one is selected and while it is pending; links to `ec2Paths.launchInstance({ imageId })`). EC2 Image Builder is left out.
- Scope select before the filter: `Owned by me` (default), `Private images`, `Public images` and `Disabled images`. Owned by me lists the AMIs made with Create image (instance Actions, see `ec2-instances.md`) and Copy AMI; empty state `No AMIs found` / "You don't own any AMIs in this Region." Private images lists every AMI that is not public ("There are no private AMIs in this Region."). Public images lists every public image (the 62 Amazon AMIs and any AMI made public). Disabled images lists the own disabled AMIs, which EC2 leaves out of the other lists ("You don't have any disabled AMIs in this Region."). The list polls every second while an AMI is `Pending`.
- `Actions` (convention), for the selected AMI: `Edit AMI permissions`, `Copy AMI`, `Manage AMI deprecation`, `Disable AMI`, `Enable AMI`, `Deregister AMI`, `Manage tags`. On an AMI another account owns (the Amazon AMIs) every item but Copy AMI is disabled with "Only AMIs that you own can be changed."; Copy AMI and Disable AMI are disabled while the AMI is pending ("This action is available when the AMI is available."). `Disable AMI` is disabled for a disabled AMI ("The AMI is disabled."), and `Enable AMI` for every other one ("This action is available when the AMI is disabled."). A disabled AMI can't be shared ("A disabled AMI can't be shared. Enable it first.") or launched: `Launch instance from AMI` is disabled with "You can't launch instances from a disabled AMI. Enable it first." Left out: copying to another Region, deregistration protection, Create template from AMI, sharing with organizations or OUs and separate snapshot permissions.
- PropertyFilter placeholder `Search`, single selection, pagination, Preferences.
- Columns: Name, AMI ID, AMI name, Source, Owner, Visibility, Status, Creation date, Platform, Root device name, Root device type, Block devices, Virtualization, Architecture, Boot mode, Deregistration protection, Usage operation, Description, Deprecation time. Visible by default: Name to Block devices.
  - Formats: Name is the Name tag or `-`; Visibility `Public` / `Private`; Status `Available`, `Pending` or `Disabled`; Platform the platform details (`Linux/UNIX`, `Windows`); Block devices `<device>=<snapshot>:<size>:<delete on termination>:<type>`.
- Split panel: `Select an AMI` / "Select an AMI above." or the selected AMI's details.

## AMI detail (`/ec2/amis/:imageId`, convention)

- h1 `<ami id>` with refresh (`Refresh AMI details`), the same `Actions` menu and `Launch instance from AMI`. Container `Details` (the split panel's key-values), table `Block devices` (Device name, Snapshot ID, Size, Volume type, Delete on termination, Encrypted), `Tags` with `Manage tags` for own AMIs (the shared EC2 Manage tags modal). Deregistering from here returns to the AMIs list.

### Manage AMI deprecation (built without a capture, labels from the AWS guide)

- Modal `Manage AMI deprecation`: AMI ID and AMI name; `AMI deprecation` with the checkbox `Enable`; when it is on, `Deprecation date and time` in UTC. Buttons `Cancel`, `Save`. The dialog stays open with the error.
- Errors: "Enter a date and a time.", "Enter a date and time in the future.", "The deprecation time can be up to 10 years from now."
- Flashes `Successfully set the deprecation time of AMI <id>.` and `Successfully disabled the deprecation of AMI <id>.` The details show it as `Deprecation time`.

### Disable AMI and Enable AMI (built without a capture, labels from the AWS guide)

- Modal `Disable AMI`: "Are you sure that you want to disable the following AMI?" with `<ami id> (<name>)` and what it means:
  - "You can't launch new instances from a disabled AMI. Instances that are already running stay as they are."
  - "Accounts that the AMI is shared with lose their access. A public AMI becomes private."
  - "The AMI and its snapshots stay, and you still pay for the snapshots. Choose Disabled images on the AMIs page to find the AMI and enable it again."
- Modal `Enable AMI`: "Are you sure that you want to enable the following AMI?" with "You can launch new instances from the AMI again." and "The AMI stays private. Accounts that could use it before it was disabled do not get their access back: share it with them again."
- Buttons `Cancel` and the name of the dialog. Flashes `Successfully disabled AMI <id>.` and `Successfully enabled AMI <id>.` The dialog stays open with the error.
- The launch and template forms never start with a disabled AMI: see `ec2-launch.md`.

### Deregister AMI (convention)

- Typed confirmation modal `Deregister AMI`: "Are you sure that you want to deregister the following AMI? You can't launch new instances from a deregistered AMI." with `<ami id> (<name>)`. Checkbox `Delete associated snapshots` (unchecked), description "Also deletes <snapshot ids>. Otherwise the snapshots stay and keep their storage." Field "To confirm deregistration, type deregister in the field.", `Cancel` / `Deregister AMI`.
- Flash `Successfully deregistered AMI <id>.` or `Successfully deregistered AMI <id> and deleted snapshot(s) <ids>.`; a warning flash per snapshot that stayed, such as `Snapshot <id> was not deleted because another AMI uses it.` When EC2 refuses, the dialog stays open with the error.

## Copy AMI (`/ec2/amis/:imageId/copy`, convention)

- h1 `Copy AMI`, description "Copy an AMI to the same Region or to another Region. The emulator runs in one Region, so the copy stays in it."
- Container `AMI copy details`: `Source AMI` (read-only `<id> (<name>)`); `AMI copy name` (default `<name>-copy`, because AMI names are unique in a Region; 3-128 characters of letters, numbers, spaces and `( ) [ ] . / - ' @ _`); `AMI copy description - optional` (default `[Copied <id> from us-east-1] <source description or name>`, 255 characters maximum); `Destination Region` (read-only us-east-1, "The emulator runs in one Region."); `Copy tags`: checkbox `Copy tags from source AMI to new AMI`; `Encryption`: checkbox `Encrypt EBS snapshots of AMI copy`, checked and disabled when the source's snapshots are encrypted.
- `Tags - optional` (the copy's tags). `Cancel` / `Copy AMI`. Flash `Successfully started copying AMI <source> to <copy>.`, then the AMIs list.

## Edit AMI permissions (`/ec2/amis/:imageId/permissions`, convention)

- h1 `Edit AMI permissions`, description "Choose who can launch instances from <ami id> (<name>)."
- A save changes only the accounts and the public access that the user changed. An account that another client added after the page opened stays, and so do the permissions of organizations and organizational units. When there are any, an information alert above the containers names them: "Organizations or organizational units can launch instances from this AMI too, and keep their access when you save: <arns>".
- Container `AMI availability`: radio `Public` ("Every AWS account can launch instances from this AMI.") / `Private` ("Only you and the accounts that you share the AMI with can launch instances from it.").
- Container `Shared accounts (n)`, "The AWS accounts that can launch instances from this AMI.": rows `AWS account ID` (placeholder `123456789012`; "Enter a 12-digit AWS account ID without hyphens.", "This account ID is already in the list."), `Add account ID`, `Remove`, empty "This AMI is not shared with any account."
- `Cancel` / `Save changes`: one ModifyImageAttribute with the added and removed permissions. Flash `Successfully updated the permissions of AMI <id>.`, then the AMI detail. If account-level Block public access for AMIs blocks new sharing, making an AMI public fails with the emulator's `OperationNotPermitted` error.

## AMI Catalog (`/ec2/ami-catalog`, captured)

- h1 `AMI Catalog`, description "An AMI is a template that contains the software configuration (operating system, application server, and applications) required to launch your instance. You can select an AMI provided by AWS, our user community, or the AWS Marketplace; or you can select one of your own AMIs."
- Container header `AMIs` with `Create Template with AMI` and primary `Launch Instance with AMI`, enabled once a product is selected; they link to `ec2Paths.createLaunchTemplate({ imageId })` and `ec2Paths.launchInstance({ imageId })` with the selected architecture's AMI.
- Tabs, two-line labels: `Quick Start AMIs (n)` / `Commonly used AMIs`; `My AMIs (n)` / `Created by me`. AWS Marketplace and Community are left out (the emulator has neither).
- Search placeholder `Search for an AMI by entering a search term e.g. "Windows"` (matches title, description, AMI name and AMI ID).
- `Refine results` with `Clear all filters`: checkbox `Free tier only` + Info; `OS category`: `All Linux/Unix`, `All Windows`; `Architecture`: only the architectures the emulator has, `64-bit (Arm)` and `64-bit (x86)` (32-bit (x86), 64-bit (Mac) and 64-bit (Mac-Arm) are left out: no such AMIs).
- Container `All products (x filtered, y unfiltered)` with pagination (50 per page) in its header, then one row per product, rows split by a divider, in three columns:
  - The OS label (`Amazon Linux`, `Ubuntu`, `Red Hat`, `SUSE Linux`, `Bottlerocket`, `Other Linux`, `Windows`; convention) with `Free tier eligible` (the image's FreeTierEligible) and `Verified provider` (owner alias `amazon`) under it in green.
  - Title: the AMI name without the architecture (`al2023-ami-2023.8.20251104.0-kernel-6.18`). IDs: `<ami id> (64-bit (x86), uefi-preferred) / <ami id> (64-bit (Arm), uefi)`. Description: the image's Description field.
  - `Platform: <amazon | ubuntu | redhat | suse | bottlerocket | linux | windows>`, `Root device type: ebs`, `Virtualization: hvm`, `ENA enabled: Yes`.
  - `Select` and the architecture radios (`64-bit (x86), uefi-preferred` / `64-bit (Arm), uefi`; the x86 variant first and selected).
  - Products: images whose Descriptions are equal once the architecture words (`x86_64`, `amd64`, `arm64`, `aarch64`, `64-bit (x86)`, `64-bit (Arm)`) are removed are one product. When that puts two builds of one architecture together, as for the Red Hat AMIs that are all "Provided by Red Hat, Inc.", the AMI names without the architecture decide. The console lists a curated set; Playground lists every public image.
- My AMIs tab (convention): the own AMIs as products, or the empty state `No AMIs` / "You don't own any AMIs in this Region."
- B4 reuses `AmiCatalogBrowser` (the product rows with search and filters, `onSelect(imageId)`) and `useImages` / `imagesApi` for "Browse more AMIs".

## Settings (`/ec2/settings`, Data protection and security captured)

- h1 `Settings`. Tabs, in the console's order: `Data protection and security`, `Allowed AMIs`, `Managed resources`, `Zones`, `Default credit specification`, `EC2 Serial Console`. Left out: Auto Scaling groups (its account settings are a stub in the emulator) and EC2 console preferences. `?tab=<id>` opens one tab (`data-protection`, `allowed-images`, `managed-resources`, `zones`, `credit-specification`, `serial-console`; anything else opens the first), as the console's `#Settings:tab=zones` does, and choosing a tab replaces the parameter. The Dashboard's Account attributes links and "Enable additional Zones" use it (`settingsPath(tab)` in `settings/settings-paths.ts`).
- **Data protection and security** (captured), one container per section, each with Info and `Manage`:
  - `Automatically backup your data` (Lifecycle Manager) is left out.
  - `EBS encryption`: "Manage the default encryption option of all new EBS volumes and copies of snapshots created in your account." One column: `Always encrypt new EBS volumes` as a status (`Enabled` success, `Disabled` error); `Default encryption key` `alias/aws/ebs` with a copy button (the console's default key, shown as is: GetEbsDefaultKmsKeyId is a stub); an info alert "The settings above only apply to the US East (N. Virginia) region. You can only launch instance types that support EBS encryption once you enable account level encryption." (the console's "Choose another region" sentence and its learn-more link are left out); `Manage` sits below the alert, not in the header. Manage (convention): modal `Manage EBS encryption`, checkbox `Enable` under `Always encrypt new EBS volumes`, `Cancel` / `Update EBS encryption`.
  - `Block public access for AMIs`: "Block public access for AMIs at the account level to prevent the public sharing of your AMIs in this Region." `Public access` `New public sharing blocked` / `Not blocked` (convention); "There are currently no publicly shared AMIs in this Region." Manage (convention): modal with checkbox `Block new public sharing`, `Cancel` / `Update`.
  - `Block public access for EBS snapshots`: "Block public access at the account level to prevent the public sharing of your snapshots in this Region." `Public access` `Not blocked` with "Users can publicly share snapshots in this Region." (captured), `New public sharing blocked`, `All public access blocked` (convention). "View public snapshots" is left out. Manage (convention): checkbox `Block public access`, then radios `Block all public access` / `Block new public sharing`.
  - `IMDS defaults`: "Set the IMDS defaults at the account level for new instance launches in this Region." `Instance metadata service`, `Enforce IMDSv2`, `Metadata version`, `Access to tags in metadata`, `Metadata response hop limit`, each `No preference` or the value (`Enabled`, `Disabled`, `V1 and V2 (token optional)`, `V2 only (token required)`, a number); note "The IMDS default settings only apply to the US East (N. Virginia) Region." Manage (convention): a modal with one select per row (and a number for the hop limit), `Cancel` / `Update`.
  - `Default host management configuration` is left out (Systems Manager).
- **Allowed AMIs** (convention, labels from the EC2 User Guide): container `Allowed AMIs` with `Manage` and the info alert "The emulator stores this setting but does not enforce it. Launches are not blocked." `Allowed AMIs settings` (`Enabled`, `Audit mode`, `Disabled`) and `AMI criteria` as JSON. Manage: the same three as radios and `AMI criteria` in a JSON editor, in the form `{ "ImageCriteria": [...] }`, `Cancel` / `Update`. A condition that EC2 does not have and an empty one (`"ImageNames": []`) are refused at the field, because the first is dropped by the SDK and the second is accepted and not stored: "Criterion <n>: EC2 has no condition "<name>". The conditions are ..." and "Criterion <n>: <name> is empty. Enter at least one value, or leave the condition out." EC2 takes the criteria only as a whole, so a save is refused when the settings changed after the dialog opened: "The Allowed AMIs settings changed since you opened this page. Nothing was saved. Open the page again to see the current state."
- **Managed resources** (convention): container `Managed resource visibility` with `Modify` and the info alert "The emulator has no managed resources, so no list changes." `Default visibility` `Hidden` or `Visible`. Modify: the two as radios, `Cancel` / `Modify visibility`.
- **Zones** (convention): table `Zones (n)`: Zone name, Zone ID, Zone type, Zone group, Network border group, Opt-in status (DescribeAvailabilityZones with all zones).
- **EC2 Serial Console** (convention): container `EC2 Serial Console access` + Manage: `EC2 Serial Console access` `Allowed` / `Prevented`. Manage: modal with checkbox `Allow`, `Cancel` / `Update`.
- **Default credit specification** (convention): table `Default credit specification` with Instance family and Default credit specification (`Standard` / `Unlimited`) for t2, t3, t3a and t4g, Manage: modal with a select per family, `Cancel` / `Update`.
- Flash after each Manage (convention): `Successfully updated <section>.` When a setting is refused, the dialog stays open with its input and shows `Failed to update <section>` with the reason inside.

## Emulator behaviour

Probed on 2026-11-15 (findings shared with `ec2.md`).

- **AMIs on release 1.0.1111 (probed 2026-12-08):**
  - CreateImage works from running and stopped instances: the image is `pending`, then `available` about 1 s later (sometimes already on the first read), owned by the account, with ImageLocation `000000000000/<name>`, SourceInstanceId and one snapshot per volume ("Created by CreateImage(<instance id>) for <ami id>"). TagSpecifications for `image` and `snapshot` apply. `NoReboot: false` causes no visible reboot (the instance stays running). `DescribeImages` with `Owners: self` lists it.
  - Names: 3-128 characters of letters, digits, spaces and `( ) [ ] . / - ' @ _`; other characters give `InvalidAMIName.Malformed`, a bad length a `ValidationError`. A name already used in the Region gives `InvalidAMIName.Duplicate` (409), also for CopyImage with the source's name. Descriptions allow 255 characters.
  - An AMI's snapshot can't be deleted while the AMI exists: `InvalidSnapshot.InUse`.
  - CopyImage: `pending` to `available` in about 1 s; `Encrypted: true` gives encrypted snapshots; `CopyImageTags` copies the tags; the description is empty when omitted. Copying an Amazon AMI works, and the copy is owned by the account.
  - ModifyImageAttribute launch permissions: Add and Remove of a `UserId` or of `Group: all` (public) in one call work and DescribeImageAttribute reads them back; a public AMI shows in the `is-public` list. Removing an account that has no permission succeeds. A malformed account ID gives `InvalidUserID.Malformed`. Adding `all` while ImageBlockPublicAccess blocks new sharing gives `OperationNotPermitted`. Works on pending images.
  - Amazon AMIs: ModifyImageAttribute and DeregisterImage answer `AuthFailure` ("Not authorized for images").
  - EnableImageDeprecation and DisableImageDeprecation work (DeprecationTime is rounded to the minute; a time in the past or more than 10 years ahead is `InvalidParameterValue`). Enable/DisableImageDeregistrationProtection answer 501 (scaffolded), so that action is left out.
  - DisableImage and EnableImage work, also when repeated. A disabled AMI has the state `disabled`; DescribeImages lists it only with `IncludeDisabled`, but always answers it by ID. RunInstances refuses it with `InvalidAMIID.Unavailable`. Disabling removes every launch permission, and enabling does not bring them back. While an AMI is disabled the emulator still accepts new launch permissions (AWS does not), a deprecation time, tags, CopyImage, and a launch template that names it.
  - DeregisterImage with `DeleteAssociatedSnapshots` returns a result per snapshot and deletes them, except one that another AMI uses (`skipped`); without it the snapshots stay. Deregistering again gives `InvalidAMIID.Malformed` (400, not NotFound); DescribeImages of the ID gives `InvalidAMIID.NotFound`.
- **Volumes:** every type creates (`creating` to `available` in about 550 ms). Encrypted volumes return no KmsKeyId. `SnapshotId` is an empty string for blank volumes (Playground shows `-`). Validation is partial: st1 below 125 GiB and a missing size are refused, gp3 IOPS above the limit, and more IOPS or throughput than the size allows, are accepted, so Playground checks them itself.
- **CreateVolume from a snapshot:** works for your own snapshots; the size must be at least the snapshot's. The snapshots of public AMIs answer `InvalidSnapshot.NotFound`, so only own snapshots are offered.
- **CopyVolumes:** the copy is gp2 unless a type is sent, so Playground always sends one. The size must be at least the source's.
- **AutoEnableIO** is stored and read back. The emulator never stops the I/O of a volume.
- **Snapshot lock:** governance and compliance locks work, and DeleteSnapshot is refused while a lock lasts (`SnapshotLocked`). A compliance lock without a cooling-off period, or after it, cannot be removed, shortened or changed to governance mode (`OperationNotPermitted`); only a longer duration is accepted. DescribeLockedSnapshots with the ID of an unlocked snapshot answers `SnapshotLockNotFound` (Playground shows "Not locked").
- **ModifySnapshotAttribute** adds or removes permissions, but not both in one call (`InvalidParameterCombination`), so Playground removes first and adds in a second call. Adding an account twice and removing one that has no permission succeed.
- **Fast snapshot restore:** `enabled` after about a second. A zone that was turned off stays listed as `disabled`.
- **Archiving:** ModifySnapshotTier and RestoreSnapshotTier finish in under a second. During a temporary restore the tier reads `standard`, and RestoreExpiryTime tells it from a permanent one.
- **RegisterImage** from a snapshot makes an `available` AMI, and the snapshot can't be deleted while the AMI exists. Whether instances start from it depends on what the snapshot holds.
- **Attach:** works for running and stopped instances (attaching to attached in about 550 ms); another zone gives `InvalidVolume.ZoneMismatch`; any device text is accepted (Playground suggests `/dev/sd[f-p]`).
- **Detach:** detaching the root volume of a running instance is accepted and leaves the instance with no block device mappings, so Playground disables it. Root volumes stay `in-use` on terminated instances; detaching and deleting them works.
- **Delete** while attached: `VolumeInUse` (409).
- **ModifyVolume:** type, size, IOPS and throughput changes apply; DescribeVolumesModifications goes modifying 0 to 42 to optimizing 63 to completed 100 in about a second. No 6-hour cooldown; shrinking is refused. DescribeVolumesModifications with `VolumeIds` of a never-modified volume answers `InvalidVolumeModification.NotFound`; Playground asks with a `volume-id` filter, which answers an empty list.
- **DescribeVolumeStatus:** `ok` with `io-enabled` passed and `io-performance` not applicable.
- **Snapshots:** pending to completed/100% in about 625 ms with no intermediate progress, Encrypted copied from the volume, FullSnapshotSizeInBytes present, no KmsKeyId or Availability Zone. CreateSnapshots (Instance) works, including `ExcludeBootVolume`, `ExcludeDataVolumeIds` and `CopyTagsFromSource`. CopySnapshot works and also accepts another SourceRegion (Playground only copies in us-east-1). Like EC2, it refuses `Encrypted=false` ("Invalid value 'false' for encrypted. You cannot set Encrypted to false."), so an unencrypted copy leaves the parameter out. Owner `amazon` lists the AMI snapshots (volume `vol-ffffffff`). DescribeSnapshotAttribute and ModifySnapshotAttribute store account IDs and the public permission; an encrypted snapshot can't be public.
- **AMIs:** 62 public Amazon AMIs (41 x86_64, 21 arm64). Images carry FreeTierEligible, BootMode, PublicSsmParameterName and DeregistrationProtection. Before release 1.0.1111, `Owners=self` was always empty because CreateImage, CopyImage and DeregisterImage were stubs.
- **Allowed AMIs:** GetAllowedImagesSettings gives back the state and the criteria that were stored, also while the setting is disabled. Nothing reads them: with the provider `none` and the state `enabled`, public AMIs are still listed and launched, and `ImageAllowed` is always true.
- **Settings:** Get/Enable/DisableEbsEncryptionByDefault, Get/Enable/DisableImageBlockPublicAccess, Get/Enable/DisableSnapshotBlockPublicAccess (both block states), Get/Enable/DisableSerialConsoleAccess, Get/ModifyInstanceMetadataDefaults (including HttpTokensEnforced; `-1` hop limit and `no-preference` clear a value) and Get/ModifyDefaultCreditSpecification all work and read back at once. GetEbsDefaultKmsKeyId is a stub. Whether RunInstances applies the IMDS and credit defaults was not checked. All are account-wide on the shared emulator: tests restore them.

## API (`/api/ec2/images`)

| Method and path                                                                 | Answer                                                                      |
| ------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `GET /?scope=self\|private\|public\|disabled`, `GET /:imageId`                  | `{ images }`, `{ image }`                                                   |
| `POST /` with `{ instanceId, name, description?, noReboot, tags }`              | 201 `{ imageId }` (CreateImage; the tags go to the image and its snapshots) |
| `POST /:imageId/copy` with `{ name, description?, copyTags, encrypted?, tags }` | 201 `{ imageId }` (CopyImage in us-east-1)                                  |
| `DELETE /:imageId?deleteSnapshots=true\|false`                                  | `{ deletedSnapshots: [{ snapshotId, returnCode }] }`                        |
| `PUT /:imageId/deprecation` (`{ deprecateAt }`, null disables it)               | 204                                                                         |
| `PUT /:imageId/state` (`{ enabled }`)                                           | 204 (EnableImage or DisableImage)                                           |
| `GET` / `PUT /:imageId/launch-permissions` (`{ public, accountIds, loaded }`)   | `{ launchPermissions }` / 204 (one ModifyImageAttribute with the changes)   |
