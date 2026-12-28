# Aurora and RDS reservations screen specs

Reserved instances and Capacity reservations of the Amazon RDS console (area `reservations`). Labels are verbatim from the real console unless marked "(convention)". The shared chrome, side nav, scope and routes are in `rds.md`; `docs/service-coverage/rds.md` records what is built.

## Captures

Two saved console pages of 2026-11-20, both with an empty list: Capacity reservations and Reserved instances. Two forms of 2026-12-28: step 1 of the purchase, and Create capacity reservation.

Built without a capture (from console conventions, the RDS user guide and the API's own terms):

- Step 2 of the purchase (one click away from a real purchase), and the details page of a reserved instance.
- The details page of a capacity reservation, and the Modify and Cancel dialogs.
- Both lists with rows, and the items of the Actions menu.

## Playground routes

| Path                                | Page                                                   |
| ----------------------------------- | ------------------------------------------------------ |
| `/rds/reserved-instances`           | Reserved instances                                     |
| `/rds/reserved-instances/purchase`  | Purchase reserved DB instance                          |
| `/rds/reserved-instances/:id`       | Reserved instance details                              |
| `/rds/capacity-reservations`        | Capacity reservations                                  |
| `/rds/capacity-reservations/create` | Create capacity reservation                            |
| `/rds/capacity-reservations/:id`    | Capacity reservation details; the title shows its name |

## Reserved instances

- h1 "Reserved instances (n)", no Info. Buttons: refresh, "Purchase Reserved DB Instance" (primary).
- Search: the console says "Filter by reserved instances"; Playground's lists say "Find reserved instances".
- Columns: "Reservation ID" (link, convention), "Lease ID", "Product", "Region", "Class", "Offering Type", "Status", "Multi AZ", "Start date", "Remaining Days", "Quantity".
- Empty: "No reserved instance found".
- Status: the API's state with a capital letter ("Active", "Payment-pending", "Payment-failed", "Retired").
- "Remaining Days" counts from the start date and the term, and stops at 0.

### Purchase reserved DB instance

A wizard with two steps. Breadcrumb "Purchase reserved DB instance".

- **Step 1 "Reserve DB instance"**, "Reserved DB instances provide you with a significant discount compared to on-demand DB instance pricing. You can reserve a DB instance for a 1 or 3 year term." Container "Reserved DB instance options", "To use an Amazon RDS reserved DB instance, you need to have a DB instance created with the same specifications as the reserved DB instance." (the external "Learn more" is left out):
  - "Engine Type" ("The type of DB engine used by the reserved instance.", "Choose an engine"): every product that has offerings, by its API name, such as `postgresql` or `oracle-se2(li)`.
  - "DB instance class" ("Choose an instance class"): the classes with an offering for the engine.
  - "Deployment options": "Multi-AZ DB instance", "Single-AZ DB instance", none chosen at first.
  - "Term" ("Choose a purchase term"): "1 year", "3 years".
  - "Offering type" ("Pricing options offered by RDS reserved instance.", "Choose an option"): "No Upfront", "Partial Upfront", "All Upfront".
  - "Region" as text, "The Region that contains all the reserved DB instances."
  - "Number of DB instances" ("Specify the number of DB instances you wish to reserve with this order."), 1 at first.
  - "Reserved (ID) - optional" ("Optional tag to track your reservation", "Enter ID"), 1 to 255 characters. The console says that it is stored in lower case; the emulator keeps the case, so that sentence is left out.
  - "Cancel", "Next".
- **Step 2 "Review and purchase"** (built without a capture): the options with "Edit", "Pricing details" (one-time payment and hourly charge, per DB instance and in total), a warning and an acknowledgement, because on AWS a purchase costs money and cannot be canceled. The warning also says that the emulator bills nothing, changes nothing for the DB instances and cannot delete the reservation until it is reset. "Purchase" without the acknowledgement shows an error and sends nothing. It loads from the click until the list page is there, because a second click would buy the same again. A refused purchase shows its reason under the step; another look at step 1 clears it and the acknowledgement.
- The terms name exactly one offering. When there is none, step 1 says so under "Offering type".
- No tags: the console asks for none, and nobody could read them later.

### Details (convention)

"Details" (Reservation ID, Status, Quantity, Product, Class, Multi AZ, Region, Start date, Remaining Days, Lease ID, Offering ID, ARN) and "Pricing" (Offering type, Term, Total one-time payment, Hourly charge). No tags: the emulator refuses the ARN in the tag operations.

## Capacity reservations

- h1 "Capacity reservations (n)" with Info. Buttons: refresh, "Actions", "Create capacity reservation" (primary). Description: "Reserved capacity offers discounted provisioned capacity for your database. Reserve capacity that matches your database engine configuration to save on your monthly bill."
- Search: the console says "Find reservations"; Playground's lists say "Find capacity reservations". Next to it "Filter engine" ("Any engine"), "Filter class" ("Any class") and the toggle "Show 'Cancelled/Expired' reservations", off at first.
- Columns: "ID" (link, convention), "Name", "Status", "Engine", "DB instance class", "Reserved capacity per AZ", "Start date", "End date".
- Empty: "No resources", "No resources to display", "Create capacity reservation".
- "Start date" shows when the reservation was created if it has no start date of its own.
- Actions (convention): "Modify", "Cancel reservation". Both need an active reservation, as in the API.

### Create capacity reservation

h1 with Info, "When you create a capacity reservation, it sets aside specified capacity and charges the On-Demand rate for the instance type." An info alert (Playground's) says that the emulator bills nothing and that DB instances do not use the capacity.

- **"Engine options"**: tiles "Engine type" (Info) with the five engines that Playground serves, "Aurora (PostgreSQL Compatible)" chosen at first.
- **"Instance configuration"**, "The DB instance configuration options below are limited to those supported by the engine that you selected above.": "DB instance class" (Info) with the class filters and the select of Create database, which starts on the class that the console prefers (`db.r7g.large`). A filter without a class is not shown. Warning "Editing restricted during reservation".
- **"Capacity reservation details"**: "DB capacity reservation name" (starts with the first free `capacity-reservation-<n>`), "Availability Zones" ("Choose AZs", the zones of the class), "Reserved capacity per AZ", and the tiles "Capacity reservation ends" ("No end time", "At a specific time" with "End date and time" in UTC).
- **"Tags - optional"**, "A tag consists of a case-sensitive key-value pair."

Left out: "Price information", because the emulator has no On-Demand prices; "Up to 40 instances, per your current limits.", because the maximum depends on the DB instances that exist; "Capacity reservation starts" ("Immediately", "At a specific time") with a start date in the future, because the emulator accepts it only for burstable classes such as `db.t3.micro`; and the "Capacity reservations" choice in Create database, because the emulator ignores it.

### Modify and cancel (convention)

- "Modify capacity reservation": "Reserved capacity per AZ" and "Capacity reservation ends". The API changes only what a request names, so the dialog sends only what the user changed. An end date and its type go together. A stored value that the user did not touch is not checked.
- "Cancel capacity reservation": "Keep" and "Cancel reservation". The cancelled reservation stays in the list, behind the toggle.

### Details (convention)

"Details", "Availability Zones" (Availability Zone, Reserved capacity, Available capacity) and "Tags", read only: the emulator refuses the ARN in the tag operations.

## API

| Route                                    | Emulator operation                                                              |
| ---------------------------------------- | ------------------------------------------------------------------------------- |
| `GET /reserved-instances`, `/:id`        | DescribeReservedDBInstances                                                     |
| `POST /reserved-instances`               | PurchaseReservedDBInstancesOffering                                             |
| `GET /reserved-offerings/products`       | DescribeReservedDBInstancesOfferings, each product once                         |
| `GET /reserved-offerings?product=`       | DescribeReservedDBInstancesOfferings, only the offerings of exactly the product |
| `GET /capacity-reservations`, `/:id`     | DescribeDBCapacityReservations                                                  |
| `POST /capacity-reservations`            | CreateDBCapacityReservation                                                     |
| `PATCH /capacity-reservations/:id`       | ModifyDBCapacityReservation; `endDate: null` takes the end date away            |
| `POST /capacity-reservations/:id/cancel` | CancelDBCapacityReservation                                                     |

## Emulator behaviour

Probed on release 1.0.1341 (2026-12-25).

- The emulator sells 2688 offerings: 8 classes, 28 products, terms of 1 and 3 years. `ProductDescription` matches a part of the name, so `postgresql` also answers `aurora-postgresql`.
- An offering ID is shaped like a UUID, but about nine of ten are not valid ones (`13ef5953-2eb8-7d90-276e-5ef3dda85c5c`), so the API passes any text on. An unknown ID answers 404, another shape 400.
- A purchase is `payment-pending` for about a second and then `active`. It counts against a quota of 40 DB instances. No operation deletes it, and it changes nothing for a DB instance.
- A capacity reservation is `active` at once, `pending` for less than a second after a change, and `cancelled` afterwards. Modify and cancel answer `InvalidDBCapacityReservationStateFault` in every other state than `active`.
- The name of a cancelled reservation stays taken. The capacity counts against a quota of 40 DB instances.
- CreateDBInstance accepts `DBCapacityReservationIdentifier`, also one that does not exist, and stores nothing: the available capacity never goes down.
- A future start needs a commitment of at least 14 days. Every class but the burstable ones answers `DBCapacityReservationUnsupportedFault`. The accepted ones become `scheduled` and cannot be modified or cancelled.
- AddTagsToResource and ListTagsForResource refuse the ARN of both kinds ("Invalid resource name").
