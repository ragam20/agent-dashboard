# Schema Database Agent Dashboard

Diagram berikut menggambarkan schema SQLite setelah migrasi `0003_source_sync`.

```mermaid
erDiagram
    activity_events {
        text id PK
        text agent_id FK
        text session_id FK
        text turn_id FK
        text model_id FK
        text event_key
        text reasoning_effort
        integer occurred_at
        integer created_at
        text event_type
        text tool_name
        text tool_call_id
        text status
        text related_external_session_id
        integer source_order
    }
    agent_sources {
        text id PK
        text agent_id FK
        text directory
        text directory_key
        text discovery_type
        integer enabled
        integer current
        integer imported_sessions
        integer imported_events
        text diagnostics
        integer last_attempt_at
        integer last_synced_at
        text last_error_code
        integer created_at
        integer updated_at
    }
    agents {
        text id PK
        text name
        integer created_at
    }
    app_settings {
        integer id PK
        integer history_import_pending
        integer onboarding_completed_at
        integer created_at
        integer updated_at
    }
    excluded_sessions {
        text agent_id PK, FK
        text external_session_id PK
        text root_external_session_id
        text parent_external_session_id
        integer excluded_at
    }
    ingestion_checkpoints {
        text id PK
        text agent_source_id FK
        text file_path
        text file_path_key
        text file_identity
        integer generation
        integer byte_offset
        integer file_size
        integer last_modified_at
        text resume
        text parser_state
        text diagnostics
        integer parser_version
        integer skipped_count
        integer invalid_count
        integer last_attempt_at
        integer last_synced_at
        text last_error_code
        integer created_at
        integer updated_at
    }
    model_pricings {
        text id PK
        text model_id FK
        text input_price
        text output_price
        text cache_read_price
        text cache_write_price
        text currency
        integer effective_from
        integer created_at
    }
    models {
        text id PK
        text agent_id FK
        text model_identifier
        text display_name
        integer first_seen_at
        integer last_seen_at
        integer created_at
        integer updated_at
    }
    projects {
        text id PK
        text name
        text working_directory
        text directory_key
        integer created_at
        integer updated_at
    }
    sessions {
        text id PK
        text agent_id FK
        text external_session_id
        text project_id FK
        text working_directory
        text parent_session_id FK
        text parent_external_session_id
        integer started_at
        integer last_activity_at
        integer created_at
        integer updated_at
    }
    token_usages {
        text id PK
        text agent_id FK
        text session_id FK
        text turn_id FK
        text model_id FK
        text event_key
        text reasoning_effort
        integer occurred_at
        integer created_at
        integer input_tokens
        integer output_tokens
        integer cache_read_tokens
        integer cache_write_tokens
        integer reasoning_tokens
    }
    turns {
        text id PK
        text session_id FK
        text turn_key
        text external_turn_id
        integer started_at
        integer ended_at
        text outcome
        integer created_at
        integer updated_at
    }
    usage_conflicts {
        text agent_id PK, FK
        text event_key PK
    }

    sessions ||..o{ activity_events : "session_id, agent_id"
    turns |o..o{ activity_events : "turn_id, session_id"
    models |o..o{ activity_events : "model_id, agent_id"
    agents ||..o{ agent_sources : "agent_id"
    agents ||--o{ excluded_sessions : "agent_id"
    agent_sources ||..o{ ingestion_checkpoints : "agent_source_id"
    models ||..o{ model_pricings : "model_id"
    agents ||..o{ models : "agent_id"
    agents ||..o{ sessions : "agent_id"
    projects |o..o{ sessions : "project_id"
    sessions |o..o{ sessions : "parent_session_id, agent_id"
    sessions ||..o{ token_usages : "session_id, agent_id"
    turns |o..o{ token_usages : "turn_id, session_id"
    models |o..o{ token_usages : "model_id, agent_id"
    sessions ||..o{ turns : "session_id"
    agents ||--o{ usage_conflicts : "agent_id"
```

## Foreign key gabungan

- `activity_events(session_id, agent_id)` merujuk ke `sessions(id, agent_id)`.
- `activity_events(turn_id, session_id)` merujuk ke `turns(id, session_id)`.
- `activity_events(model_id, agent_id)` merujuk ke `models(id, agent_id)`.
- `sessions(parent_session_id, agent_id)` merujuk ke `sessions(id, agent_id)`.
- `token_usages(session_id, agent_id)` merujuk ke `sessions(id, agent_id)`.
- `token_usages(turn_id, session_id)` merujuk ke `turns(id, session_id)`.
- `token_usages(model_id, agent_id)` merujuk ke `models(id, agent_id)`.

`app_settings` menyimpan konfigurasi aplikasi dan tidak memiliki foreign key.
