# API Documentation

Base URL: `/api`. All protected endpoints require `Authorization: Bearer <JWT>`. JSON responses use `{ "data": ... }`; list responses also include `pagination`.

## Authentication
| Method | Endpoint | Access | Body / behavior |
|---|---|---|---|
| POST | `/auth/register` | Public, rate limited | `{name,email,password}`; creates student |
| POST | `/auth/login` | Public, rate limited | `{email,password}`; returns `{token,user}` |
| GET | `/auth/me` | Any authenticated user | Current user |

## Equipment
| Method | Endpoint | Access | Behavior |
|---|---|---|---|
| GET | `/lab/equipment` | Authenticated | Query: `page`, `limit`, `search`, `category`, `status`, `available=true` |
| GET | `/lab/equipment/categories` | Authenticated | Distinct sorted categories; retired categories hidden from students |
| GET | `/lab/equipment/:id` | Authenticated | Equipment details |
| POST | `/lab/equipment` | Staff/Admin | `{name,description,category,total_quantity,condition,status,image}`; availability starts at total |
| PUT | `/lab/equipment/:id` | Staff/Admin | Partial equipment update; `total_quantity` cannot go below reserved quantity |
| DELETE | `/lab/equipment/:id` | Staff/Admin | Fails with 409 while pending/confirmed bookings exist |
| GET | `/lab/equipment/:id/booking` | Staff/Admin | Bookings for one equipment item; query `page`, `limit`, `status` |

## Bookings
| Method | Endpoint | Access | Behavior |
|---|---|---|---|
| POST | `/lab/booking` | Student | `{equipment_id,quantity,expected_return_date}`; reserves stock atomically |
| GET | `/lab/booking` | Authenticated | Student sees own; staff/admin see all. Filters: `status`, `equipment_id`, `student_id` (staff/admin) |
| GET | `/lab/booking/:id` | Owner or Staff/Admin | Other students receive 404 |
| POST | `/lab/booking/:id/cancel` | Owner or Staff/Admin | Cancels eligible pending/confirmed booking and releases stock once |
| POST | `/lab/booking/:id/approve` | Staff/Admin | `pending -> confirmed` |
| PUT | `/lab/booking/:id/status` | Staff/Admin | `{status:"completed"|"cancelled"}`; only permitted forward transitions |

## Administration
| Method | Endpoint | Access | Body / behavior |
|---|---|---|---|
| GET | `/admin/users` | Admin | Query `page`, `limit`, `role`, `search`; returns users and pagination |
| POST | `/admin/users` | Admin | `{name,email,password,role:"staff"|"admin"}` |
| PATCH | `/admin/users/:id` | Admin | `{role}` and/or `{isActive}`; self-deactivation rejected |

## Errors
`400` invalid input/filter; `401` missing/invalid/expired JWT or disabled account; `403` insufficient role; `404` missing resource or booking not owned by student; `409` insufficient stock, invalid lifecycle transition, duplicate email, inventory conflict, or delete conflict; `429` auth attempt limit; `500` unexpected server error.

## Realtime
Connect to Socket.IO using `io(origin,{auth:{token}})`. Private events `booking.created`, `booking.updated`, `booking.cancelled` are sent to the owner and staff/admin room. `availability.updated` broadcasts stock-only information to authenticated sockets.
