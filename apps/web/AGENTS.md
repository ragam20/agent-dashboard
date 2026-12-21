# AGENT.md

## Project Overview
Agent Dashboard is a personal, local-first web application for monitoring AI coding agents such as Codex and Claude Code.



## Project Structure

```md
src
├── app
│   └── pages
│       └── dashboard
│           ├──<feature> 
│           └── <...>
├── assets
├── components
│   ├── layout
│   └── ui
├── config
├── features
    └── <feature>/
        ├── api/
        ├── components/
    ...
├── hooks
├── lib
└── types
```

 app/
This directory contains pages such as dashboard pages, not-found pages, error pages, and etc.

assets/
This directory used for storing .svg, .png, or related icon or image.

components/
You can create custom components, layout, animation component in this directory.
Don't create page in this directory.
components/ui
This directory for ShadcnUI components.

config/
Only contains app configuration such as env, paths, etc.

features/
These are features directory. Where feature api and it is component live together. API may call inside components.

For example:

features/<feature>/components
feature components such as show list, add a new item, show table, and etc

features/<feature>/api
call the APIs data from Backend. Create separate file for each API request.
create response from api in src/types/response.ts

hooks/
Your custom hooks.

types/
Base API response
Create response here.

## Design System

see DESIGN.md
