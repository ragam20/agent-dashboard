# AGENTS.md

## Project Overview

Root of agent dashboard.

```md
.
├── apps
│   ├── server
│   └── web
└── shared
```


`apps/server`

Backend application responsible for data ingestion, business logic, database operations, and REST APIs.

- Node.js
- TypeScript
- Express

`apps/web`

Frontend application responsible for data visualization and user interaction.

- React
- TypeScript
- Vite
- Tailwind CSS
- shadcn/ui

`shared`

Contains reusable code shared between the frontend and backend.

- Shared types
- Shared validation schemas
- Shared constants
- Shared utilities
