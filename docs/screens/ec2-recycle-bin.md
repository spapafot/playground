# EC2 Recycle Bin screen specs

The Recycle Bin of deleted snapshots, AMIs and volumes, with its retention rules. The real console has it as a service of its own; Playground puts it under EC2 at `/ec2/recycle-bin`, because the EC2 lists open it. Shared EC2 chrome: `docs/screens/ec2.md`.

**Built without a capture.** Only the `Recycle Bin` button of the Volumes and Snapshots lists is captured. Everything on these pages is a convention.

## Entry points

- `Recycle Bin` button in the header of the Volumes and Snapshots lists, between refresh and Actions. It opens the Resources tab with the type of that list (`?type=EBS_VOLUME`, `?type=EBS_SNAPSHOT`, `?type=EC2_IMAGE`). There is no side navigation item, as in the console.

## Recycle Bin (`/ec2/recycle-bin`)

- h1 "Recycle Bin" with Info, "Recover snapshots, AMIs and volumes that were deleted while a retention rule applied to them." Tabs "Resources" (first) and "Retention rules" (`?tab=rules`).
- **Resources**: single selection, "Find resources", the select "Resource type" (EBS snapshots, EBS-backed AMIs, EBS volumes), refresh and "Recover". Columns: Resource ID; Volume ID and Description (snapshots), AMI name and Description (AMIs), Size (volumes); Entered Recycle Bin; Deleted permanently. Empty: "No snapshots in the Recycle Bin", "Deleted snapshots are kept here when a retention rule applies to them." (with the type's own word).
- "Recover" opens the modal "Recover snapshot" (AMI, volume): "Recover `<id>`? It goes back to your snapshots with the tags it had." Flash "Successfully recovered `<id>`." A resource that left the bin meanwhile: "`<id>` is no longer in the Recycle Bin. It was recovered or deleted permanently." (the emulator calls its ID malformed).
- **Retention rules**: single selection, "Find retention rules", refresh, "Actions", primary "Create retention rule". Columns: Retention rule ID (link), Name, Resource type, Applies to ("All AMIs", "All AMIs but those with 2 tags", "EBS snapshots with 1 tag"), Retention period, Lock state (Unlocked, Locked, Unlocking), Status (Pending, Available). Empty: "No retention rules", "Without a retention rule, a deleted resource is gone at once."
- Actions, here and on the rule's page: "Edit retention rule", "Lock retention rule" or "Unlock retention rule", "Manage tags", "Delete retention rule" (typed "delete"). A locked or unlocking rule has Edit and Delete off, with the reason. Lock is off for a rule with tags to match or exclusion tags. A rule that is unlocking shows "Lock retention rule" again, with its unlock delay fixed: locking it ends the unlock. When a rule is not locked or unlocked, or its tags are not saved, the dialog stays open and shows the error inside.

## Create and edit retention rule (`/ec2/recycle-bin/rules/create`, `/ec2/recycle-bin/rules/:ruleId/edit`)

- **Rule details**: "Retention rule name - optional" (saved as the Name tag), "Retention rule description - optional" (up to 255 characters).
- **Rule settings**: "Resource type" (fixed when editing), checkbox "Apply to all resources", then "Resource tags to match" (1-50) or, for all resources, "Exclusion tags - optional" (up to 5). "Retention period (days)": 1-365, volumes 1-7.
- **Rule lock settings** (create only): "Unlock" or "Lock". Lock shows "Unlock delay period (days)" (7-30) and the warning "A locked rule cannot be deleted for at least 7 days", with a checkbox that must be confirmed: "I understand that this rule cannot be changed or deleted for at least 7 days." The dialog "Lock retention rule" has the same fields.
- **Tags - optional** (create only).
- Buttons "Cancel", "Create retention rule" or "Save retention rule". An edit sends only what the user changed since the page loaded; the tags that decide which resources the rule covers count as one setting. Errors: "Add a tag, or apply the rule to all resources.", "This tag is in the list already.", "Enter a whole number of days from 1 to 7 for volumes.", "Enter a whole number of days from 7 to 30.", "Confirm that you understand this."

## Retention rule details (`/ec2/recycle-bin/rules/:ruleId`)

- h1 the name, or the ID without one. Details: Retention rule ID (copy), Description, Status, Resource type, Applies to, Retention period, Lock state, Unlock delay period, Unlocked from, Retention rule ARN (copy).
- Tables "Resource tags to match" or "Exclusion tags", and "Tags" with "Manage tags".
- "Unlock retention rule" (modal): "The unlock delay period of 7 days starts now. The rule stays locked until it ends, and only then can be changed or deleted."

## API (`/api/ec2/recycle-bin`)

- `GET /rules`, `POST /rules`, `/rules/:ruleId` (GET, PUT, DELETE), `/rules/:ruleId/lock` (PUT with the unlock delay, DELETE to unlock), `PUT /rules/:ruleId/tags`.
- `GET /resources?resourceType=`, `POST /resources/:resourceType/:resourceId/restore`.

## Emulator behaviour

- A rule is `pending` for less than a second after it was created or changed. Only a rule that is available keeps resources.
- ListRules needs a resource type and answers neither the type, the tags nor the status, so the API asks once per type and reads each rule.
- A tag to match without a value matches only resources whose tag has an empty value. One key can be in a rule with several values.
- A volume in the bin cannot be described or deleted, and its tags are back after it is recovered. Deleting the rule leaves the resources in the bin until their date.
- UpdateRule turns a rule for tags into one for all resources and back. It ignores another resource type without an error.
- A lock is refused for a rule with tags to match (`ConflictException`) or exclusion tags (`ValidationException`).
- **The lock is enforced.** UpdateRule and DeleteRule of a locked rule answer `ConflictException`, also during the unlock delay. TagResource still works, so the tags of a locked rule can change, its name too.
- UnlockRule starts the delay and reports its end. LockRule works again in that time, but only with the same delay, and clears the end. Another delay answers `ConflictException`.
