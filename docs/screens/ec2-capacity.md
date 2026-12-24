# EC2 capacity screen specs

Capacity Reservations, Capacity Blocks, Dedicated Hosts and Reserved Instances. Shared chrome, routes and cross-area emulator facts are in `ec2.md`; `docs/service-coverage/ec2.md` records what is built. Labels are verbatim from the real console unless marked "(convention)".

## Captures used

- Capacity Reservations: none. The section is **built without a capture**: the terms come from the EC2 User Guide and the API, the layout from the console's conventions.
- Dedicated Hosts: the saved console pages of the empty list and of `Allocate Dedicated Host` (2026-11-14). The details page and the dialogs are **built without a capture**.
- Reserved Instances: the saved console pages of the empty list and of the purchase dialog before a search (2026-11-14). The search results, the cart, the details panel and the other dialogs are **built without a capture**, with the labels that the EC2 User Guide names.

## Capacity Reservations (`/ec2/capacity-reservations`, convention)

### List

- Full-page table, header `Capacity Reservations` with the counter `(n)` and Info. Actions in order: refresh icon, `Actions`, `Purchase Capacity Blocks for ML`, primary `Create Capacity Reservation`.
- Single selection. Columns: `Name` · `Capacity Reservation ID` (link) · `Reservation type` (`On-Demand`, `Capacity Block`, `Interruptible`) · `State` · `Instance type` · `Total capacity` · `Available capacity` · `Availability Zone` · `Platform` · `Tenancy` · `Instance eligibility` (`Open`, `Targeted`) · `Start date` · `End date` (`Manually` without one) · `Capacity Reservation Fleet ID`.
- Sorted by name. Reservations without a name follow, the newest first, because cancelled reservations stay in the list.
- Empty state: `No Capacity Reservations`, "You do not have any Capacity Reservations in this Region."
- `Actions` (also on the detail page), each enabled only when the reservation allows it: `Edit` · group `Manage capacity`: `Split`, `Move`, `Manage interruptible capacity` · `Cancel reservation` · `Manage tags`. A Capacity Block and an interruptible reservation allow only `Manage tags`.

### Details (`/ec2/capacity-reservations/:capacityReservationId`)

- h1 the ID. `Capacity Reservation details`: Capacity Reservation ID · Name · State · Reservation type · Instance type · Platform · Availability Zone (with the zone ID) · Tenancy · Instance eligibility · Start date · End date · Commitment ends · Created · Capacity Block ID · Capacity Reservation Fleet ID · Capacity Reservation ARN.
- `Capacity`: Total capacity · Available capacity · Used capacity · `Interruptible capacity` (`<n> in <link>`; on the interruptible reservation itself `Source Capacity Reservation`), then a progress bar `Capacity in use` with "`<used>` of `<total>` instances".
- `Instances`: Name · Instance ID (link) · Instance state · Launch time, for the instances that use the reservation. `Tags` with `Manage tags`.
- Not found: `Capacity Reservation not found`.

### Dialogs

| Dialog                                        | Fields and rules                                                                                                                                                                                                                                                             |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Edit`                                        | `Total capacity` (not below what is in use, and at most 1,000 more or less than now), `Capacity Reservation ends` (`Manually`, `Specific time`), `Instance eligibility` (fixed while instances use the reservation). `Save` sends only what changed                          |
| `Split` (header `Split Capacity Reservation`) | `Quantity to split` (at least one instance stays in the source), `Tags of the new Capacity Reservation`. Confirm `Split`                                                                                                                                                     |
| `Move` (header `Move capacity`)               | `Destination Capacity Reservation` (only active ones with the same instance type, platform, Availability Zone, tenancy and end type), `Quantity to move`. Confirm `Move`                                                                                                     |
| `Manage interruptible capacity`               | `Interruptible instances`: the capacity that an interruptible reservation holds. 0 takes all of it back                                                                                                                                                                      |
| `Cancel reservation`                          | Confirm `Cancel reservation`, dismiss `Keep`. Running instances keep running. Inside a commitment the dialog asks for a quote first (`Get cancellation quote`: Quote ID, Quote expires, Committed instances, Charged hours, Charges end), and cancelling accepts its charges |

A refused save or quote keeps the dialog open and shows the error inside. A refused cancellation closes it and reports the error in a red flash.

### Create Capacity Reservation (`/create`)

- `Instance details`: `Instance type` (searchable), `Platform` (default `Linux/UNIX`), `Availability Zone` (only zones that offer the type), `Tenancy` (`Default`, `Dedicated`), `Total capacity` (1 to 1,000, default 1).
- `Reservation details`: `Capacity Reservation starts` (`Immediately`, `At a specific time`), `Capacity Reservation ends` (`Manually`, `Specific time`), `Instance eligibility` (`Open`, `Targeted`). A future start needs `Start date and time` (5 to 120 days ahead) and `Commitment duration (days)` (at least 14), and allows only `Targeted`. An end date must lie after the commitment.
- `Tags - optional`. Buttons `Cancel`, `Create`. Flash `Successfully created Capacity Reservation <id>`.

### Purchase Capacity Blocks for ML (`/purchase-capacity-block`)

- `Capacity attributes`: `Instance type` (the accelerated types that AWS sells as blocks: P4d, P4de, P5, P6 and Trn families), `Total capacity` (1 to 64), `Duration (days)` (1 to 14, or a multiple of 7 up to 182), `Earliest start date and time - optional`. Button `Find Capacity Blocks`.
- `Recommended Capacity Blocks`: the ten earliest offerings with Start date, End date, Availability Zone, Total capacity and Upfront price; single selection.
- `Capacity Block details`: `Platform`, `Tags - optional`. Primary `Purchase Capacity Block` opens a dialog that says the block cannot be changed or cancelled and asks to type `confirm`.

### Left out

- Capacity Reservation Fleets: the console has no page for them, they are made with the CLI. The reservations of a fleet are listed with its ID.
- Sharing with other accounts and billing assignment (the emulator has one account), and changing the start date of a future-dated reservation (needs a quote that the emulator cannot create).

### Emulator behaviour

- An open reservation takes matching instances without a target. The preference `capacity-reservations-only` is stored but not enforced. A stopped instance keeps its place.
- A launch into a reservation of another type, platform, zone or tenancy, or with too few free places, always answers `ReservationCapacityExceeded`. Without a subnet the instance goes to the zone of its reservation. The market type `interruptible-capacity-reservation` without a target is accepted and takes any open reservation, and a Spot Instance can name a reservation: the launch form allows neither. The reservation settings of an instance change only while it is stopped.
- ModifyCapacityReservation refuses a total below the used capacity and a change of eligibility while in use. Cancelling works while in use: the instances keep running without the reservation. Cancelled reservations stay listed.
- CreateCapacityReservationBySplitting keeps at least one instance in the source. MoveCapacityReservationInstances may empty it to 0.
- Future-dated reservations are `scheduled` after a short `assessing`. Inside the commitment a cancellation needs CreateCapacityReservationCancellationQuote. CreateCapacityReservationDateChangeQuote is a stub (501).
- A zone that does not offer the type is accepted, so the form offers only the zones that have it. The placement group of a reservation never validates.
- CreateInterruptibleCapacityReservationAllocation moves capacity to a second reservation (`Interruptible`) within seconds; the update call returns it, and 0 ends the allocation. No instance is interrupted: one that runs in the reservation keeps running without it.
- Capacity Blocks: the emulator sells blocks for every instance type. A purchased block is `payment-pending`, then `scheduled`, then `active`, and cannot be modified or cancelled. The purchase takes tags for the block only, so Playground tags its reservation afterwards. Launches into a block work, also before it starts, and do not lower its available capacity.

## Dedicated Hosts (`/ec2/dedicated-hosts`)

### List

- Full-page table, header `Dedicated Hosts` with the counter `(n)` and Info. Actions in order: refresh icon, `Actions`, primary `Allocate Dedicated Host`.
- Single selection. Columns: `Name` · `Host ID` (link) · `Availability Zone` · `State` · `vCPU utilization` (`<used> of <total> (<n>%)`) · `Instance family` · `Instance type` ("-" for a host that takes every type of its family) · `Host Reservation ID` · `AMD SEV-SNP` · `Owner` · `Auto-placement` · `Host recovery` · `Host maintenance` · `Allocation time` · `Release time` · `Physical cores` · `Sockets` · `Total vCPUs`.
- Sorted by name. Hosts without a name follow, the newest first, because released hosts stay in the list.
- Empty state: `No Dedicated Hosts`, "You do not have any Dedicated Hosts in this Region."
- `Actions` (also on the details page): `Launch instance(s) onto host` (the launch form with `?hostId=`) · `Modify host` · `Release host` · `Manage tags`. A released host allows only `Manage tags`, and `Release host` waits until no instance runs on the host ("Stop or terminate the instances on the host first.").

### Details (`/ec2/dedicated-hosts/:hostId`, convention)

- h1 the ID. `Details` with the columns of the list. `Available capacity`: Instance type · Available · Total. `Instances`: Instance ID (link) · Instance type. `Tags` with `Manage tags`.
- Not found: `Dedicated Host not found`.

### Dialogs (convention)

- `Modify host`: the three switches of the allocate form, `Support multiple instance types` and `Instance type` within the family of the host. `Save` sends only what changed.
- `Release host`: "Are you sure that you want to release the Dedicated Host `<id>`? You cannot launch instances onto it afterwards. The released host stays in the list." Confirm `Release`.

### Allocate Dedicated Host (`/allocate`)

- h1 `Allocate Dedicated Host`, "Dedicated Hosts allow you to provision EC2 instances on physical servers fully dedicated for your use."
- `Dedicated Host settings`, in order:

| Field                             | Captured text and rules                                                                                                                                                                                                                                          |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Name tag`                        | placeholder "Name your Dedicated Host"; becomes the tag `Name`                                                                                                                                                                                                   |
| `Instance family`                 | "Specifies the instance family to be supported by the Dedicated Host."; the families that run on a Dedicated Host                                                                                                                                                |
| `Support multiple instance types` | "Launch different instance types from the same instance family on the Dedicated Host."; `Enable`, off. "Not supported for the selected instance family." for a family on Xen or with a single type (convention)                                                  |
| `Instance type`                   | "The instance type that can be launched onto the Dedicated Host(s)."; away when the host takes several types                                                                                                                                                     |
| `Availability Zone`               | "The Availability Zone in which the Dedicated Host is located."; only the zones that offer the type                                                                                                                                                              |
| `Instance auto-placement`         | "Disabling auto-placement will preserve the Dedicated Host for targeted launch requests. Enabling auto-placement will allow untargeted (no host ID specified) launch requests to succeed."; `Enable`, off                                                        |
| `Host recovery`                   | "Automatically restarts your instances on to a new replacement host if your current host is unreachable due to a permanent failure."; `Enable`, off                                                                                                              |
| `Host maintenance`                | "Automatically allocates a new dedicated host when degradation is detected on current host, and reboots your instances on the new host during a scheduled maintenance event. Degraded hosts are reachable until a maintenance event is initiated."; `Enable`, on |
| `AMD SEV-SNP`                     | "Enable AMD SEV-SNP confidential computing. The host will be rebooted during allocation to apply the latest security firmware."; `Enable`, off, only for types that have it                                                                                      |
| `Quantity`                        | "The number of Dedicated Hosts you'd like to purchase for this configuration.", "Note: You will be billed per allocated Dedicated host, not per instance."; 1 to 100, default 1                                                                                  |

- `Tags - optional`. Buttons `Cancel`, `Allocate`. Flash `Successfully allocated Dedicated Host <id>`, or `Successfully allocated <n> Dedicated Hosts`.

### Left out

- `Dedicated Host Reservations`: a billing discount, with pages of its own. A host that has one shows its ID.
- `Share host` (the emulator has one account), `Outpost ARN` and `Hardware asset ID` (no Outposts), `Config recording` and `Config timeline` (AWS Config), `Preview code`.

### Emulator behaviour

- AllocateHosts takes a type or a family, not both. It accepts types that do not run on a Dedicated Host, a zone without the type and AMD SEV-SNP on every type, so the form offers only what fits. A family without host support gives a host with no capacity.
- ModifyHosts works while instances run on the host, and only within its family. ModifyHosts and ReleaseHosts answer 200 and list the hosts they refused, which the API turns into an error.
- Released hosts stay listed as `released`, and their tags can still change. A missing ID answers `InvalidHostID.Malformed`, so the API looks the host up in the list.
- Auto-placement, host recovery and host maintenance are stored only: the emulator places no instance by itself and no host ever fails. An instance with the tenancy `host` and no host ID runs on no host, so the forms always ask for one.
- RunInstances checks only that the host exists. It starts instances above the capacity, of another type, in another zone, in a placement group or as Spot Instances, which AWS refuses. The launch form checks all of these.
- A stopped instance leaves the capacity and the instance list of its host. The host can be released then, and the instance still starts afterwards with the ID of the released host.

## Reserved Instances (`/ec2/reserved-instances`)

### List

- Full-page table, header `Reserved Instances` with the counter `(n)` and Info. Actions in order: refresh icon, `Actions`, primary `Purchase Reserved Instances`. Property filter `Filter by attributes or search by keyword`.
- Multi-select. Columns: `ID` · `Instance type` · `Scope` · `Availability Zone` · `Instance count` · `Start` · `Expires` · `Term` · `Payment option` · `Offering class` · `Hourly charges` · `Platform` · `State`. Playground adds `Name` in front, for the Name tag.
- Sorted by start, the latest first, because retired and deleted purchases stay in the list.
- Empty state: "You currently have no Reserved Instances in this region.", "To buy a Reserved Instance, click the Purchase Reserved Instances button.", button `Purchase Reserved Instances`.
- Split panel: `0 Reserved Instances selected`, "Select a Reserved Instance above". With one selected, tabs `Details`, `My Listings` (Listing ID · Listing state · Created · Current upfront price · Total · Available · Sold · `Cancel listing`) and `Tags`.
- `Actions`: `Modify Reserved Instances` · `Sell Reserved Instances` · `Exchange Reserved Instances` · `Renew Reserved Instances` · `Delete queued Reserved Instances` · `Manage tags`. A disabled one says what it needs.

### Purchase Reserved Instances (dialog)

- Checkbox `Only show offerings that reserve capacity`, which adds `Availability Zone` (`No preference` first); selects `Platform`, `Offering class` (`Any`), `Instance type`, `Term` (`Any`), `Payment option` (`Any`); button `Search`. `Tenancy` is left out, because the emulator sells the default one only.
- `Instance type` offers only the types that have offerings, with the text "The emulator sells Reserved Instances for previous-generation types only."
- Results (convention): Instance type · Availability Zone · Term · Effective rate · Upfront price · Hourly rate · Payment option · Offering class · Desired quantity · `Add to cart`.
- Footer: "You currently have no items in your cart." or the number of items, `Cancel`, `View cart`.
- Cart: Quantity, prices, `Order on` (`Now` when empty, otherwise a date after today and within three years, regional offerings only), `Remove`, `Total due now`, the warning "A purchase cannot be removed until the emulator is reset." and `Order all`. Each item is one order. Items whose order fails stay in the cart with the reason.

### Other dialogs (convention)

| Dialog                             | Fields and rules                                                                                                                                                                                                                                                                       |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Modify Reserved Instances`        | A row for each target: Scope, Availability Zone, Count; `Add`, `Remove`. The counts add up to the current total. Several purchases can be changed together when the type, the terms and the end date are the same. Off while one of them has an active listing. `Submit modifications` |
| `Sell Reserved Instances`          | Standard class only. Number of instances to sell, upfront price per instance for the current month, and the prices of the following months, which fall by the same amount until one is typed (`Reset` undoes that). `List Reserved Instances`                                          |
| `Exchange Reserved Instances`      | Convertible class only. The search of the purchase dialog with `Find offering`, then `Review` with the value of both sides and `Payment due`, then `Exchange`. An exchange that EC2 refuses shows the reason and disables the button                                                   |
| `Renew Reserved Instances`         | Queues the same regional offering for the moment the term ends. `Order all`                                                                                                                                                                                                            |
| `Delete queued Reserved Instances` | For queued purchases, one or several. When some are refused, the dialog names both kinds and keeps the refused ones                                                                                                                                                                    |

### Left out

- The notice about Savings Plans, which the emulator does not have.
- A change of the instance size (see below) and the history of modifications.

### Emulator behaviour

- **Offerings:** 42 previous-generation types (a1, c1, c3, cc1, cc2, cg1, cr1, g2, hi1, hs1, i2, m1, m2, m3, r3, t1), for Linux/UNIX and Windows with and without "(Amazon VPC)", one and three years, each payment option and class, regional and in each zone. No dedicated tenancy and no offerings of other sellers. The hourly price is in `UsagePrice`; `RecurringCharges` is empty.
- **Purchase:** `payment-pending`, then `active` after one to two seconds. With a `PurchaseTime` in the future it is `queued`, also for zonal offerings and more than three years ahead, which EC2 refuses. A purchase that took effect cannot be removed. A deleted queued one stays listed as `queued-deleted`.
- **Modify:** about a second later the old purchase is `retired` and new ones are `active` with the same start and end. Tags are not copied. The total count must stay the same even when the size changes, while EC2 keeps the total capacity, so Playground does not offer the size. `DescribeReservedInstancesModifications` is a stub (501).
- **Sell:** one active listing for each purchase. The price in effect is the one for the months left, where a part month counts as one. A cancelled listing stays listed.
- **Exchange:** at once. The new purchase has as many instances as the old one, and a target worth less is refused in the quote.
