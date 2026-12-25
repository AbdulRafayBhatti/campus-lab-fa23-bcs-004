# Database Design

MongoDB via Mongoose. All timestamps are stored as `created_at` and `updated_at`.

## User
`name` (required, max 100), `email` (required, unique, lowercase), `password` (required, bcrypt hash, excluded by default), `role` (`student|staff|admin`), `isActive` (boolean). Email is uniquely indexed. Public registration always assigns student role.

## Equipment
`name`, `description`, `category`, `total_quantity`, `available_quantity`, `condition` (`new|good|fair|poor`), `status` (`active|maintenance|retired`), `image`. Indexes on `(category,status)` and `name`. `available_quantity` is server-managed. Reserved units = total - available.

## Booking
`equipment_id` -> Equipment, `student_id` -> User, `verifier_id` -> User/null, `quantity` (positive integer), `status` (`pending|confirmed|completed|cancelled`), `expected_return_date`, `actual_return_date`. Indexes on equipment, student, and status.

## Inventory invariants
Pending and confirmed bookings reserve stock. Cancellation and completion release it once. Reserve is a conditional atomic MongoDB update; insufficient stock returns HTTP 409. Updating total stock preserves currently reserved quantity. The current implementation intentionally supports standalone MongoDB without multi-document transactions; see limitations in PROJECT_CONTEXT.
