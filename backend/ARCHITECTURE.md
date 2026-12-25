# Architecture

```mermaid
flowchart TD
  Browser[React + Vite SPA] -->|HTTP JSON / JWT| API[Express API]
  Browser <-->|Socket.IO / JWT| RT[Socket.IO Server]
  API --> Auth[Authentication + RBAC]
  API --> Equip[Equipment Controller]
  API --> Book[Booking Controller]
  API --> Admin[Admin Controller]
  Equip --> Mongo[(MongoDB)]
  Book --> Mongo
  Admin --> Mongo
  Equip --> Cache[Redis Cache]
  Book --> Cache
  API --> RT
  RT --> Rooms[User and Staff Rooms]
```

```mermaid
sequenceDiagram
  participant S as Student SPA
  participant A as Express API
  participant M as MongoDB
  participant R as Redis
  participant IO as Socket.IO
  S->>A: POST booking (JWT, quantity)
  A->>M: Conditional atomic decrement
  alt enough stock
    M-->>A: Updated equipment
    A->>M: Create pending booking
    A->>R: Invalidate equipment versions
    A->>IO: Emit booking.created + availability.updated
    A-->>S: 201 booking
  else insufficient stock
    M-->>A: No matching item
    A-->>S: 409 Conflict
  end
```

Backend structure: routes -> controllers -> services -> Mongoose models. Middleware handles authentication, authorization, validation, and errors. Redis is an optional cache; MongoDB remains source of truth. Frontend centralizes HTTP requests in Axios and role-aware routing in React Router.
