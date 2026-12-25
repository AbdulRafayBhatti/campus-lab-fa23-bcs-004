# Final exam versioned API
The original API_DOCUMENTATION.md describes legacy midterm routes. The new frontend uses these routes on the same Express application.

| Method | Path | Access and response |
|---|---|---|
| POST | /api/v1/auth/login | username/password; 200 {accessToken,user} |
| GET | /api/v1/resources?page=1&limit=6&q= | Public; {data,meta:{page,limit,total,totalPages}} |
| GET | /api/v1/resources/:id | Public; {data}; 404 for invalid or unknown id |
| POST | /api/v1/bookings | Student; {equipment_id,quantity,expected_return_date}; 201 {data}, 409 insufficient units, 422 invalid input |
| GET | /api/v1/bookings/mine | Student; own loans only, {data,meta} |
| GET | /api/v1/bookings | Staff-only extension; all loans, {data,meta} |
| PATCH | /api/v1/bookings/:id/status | Staff only; {status}; 200 {data}; 409 invalid transition |
| GET | /api/health | Backend MongoDB connection readiness; 200 or 503 |

All protected routes require Authorization: Bearer ACCESS_TOKEN. API error responses use {error:{message,details?}}. Pending may become confirmed or cancelled; confirmed may become completed or cancelled; completed and cancelled are terminal.
