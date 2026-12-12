# AGENTS.md

## Project Overview

Agent dashboard

## Tech stack:

- Typescript 
- Express
- Sqlite 
- Drizzle ORM

## Project Structure

```md
src
    ├── config
    ├── controllers
    ├── db
    │   └── schema
    ├── exceptions
    ├── middlewares
    ├── repositories
    ├── responses
    ├── routes
    ├── services
    ├── types
    └── utils
```

`config/`
Configuration for Backend application.

`controllers/`
Handle HTTP request and responses. This layer can call services layer.

`db/`
Table definition, constraint, relation, index use Drizzle ORM.

`exceptions/`
Custom error exception.

`repositories/`
Handle database operation and we can query use Drizzle ORM.

`responses/`
Format definition for HTTP responses API.

`routes/`
Contains endpoint and HTTP method.

`services/`
Handle business logic and business rules.

`middlewares/`
Validate incoming requests.

`types/`
Contain dto (data transfer object)


## Coding Conventions
- Prefer simple, readable solutions.
- Use TypeScript strict typing.
- Avoid any unless justified.
- Use async/await for asynchronous operations.
- Follow existing naming conventions.
- Reuse existing utilities before creating new ones.
- Avoid introducing unnecessary abstractions.

## Safety
- Do not create or run test unless requested.
- Never expose secrets or credentials.
- Do not modify environment files unnecessarily.
- Do not run destructive database operations without approval.
- Do not commit or push changes unless requested.
