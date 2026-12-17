"""Preloaded 36-message demo conversation, 5 constraints, and 4 versioned snapshots."""

from __future__ import annotations

from copy import deepcopy
from typing import Any, Dict, List

from token_utils import estimate_items_tokens, estimate_messages_tokens


def build_seed_messages() -> List[Dict[str, Any]]:
    """Return a realistic 36-message SaaS cloud backend conversation across 3 sessions."""
    return [
        # ---------------- Session 1: Core Architecture & Constraints (msg_01 .. msg_12) ----------------
        {
            "id": "msg_01",
            "session": 1,
            "session_label": "Session 1: Core Architecture & Constraints",
            "role": "user",
            "content": (
                "We are designing the backend for PulseLedger, a B2B SaaS analytics and billing "
                "platform targeting European fintech startups. Before picking services, let's lock "
                "down our core architecture and hard constraints."
            ),
            "timestamp": "2026-12-10T09:00:00Z",
        },
        {
            "id": "msg_02",
            "session": 1,
            "session_label": "Session 1: Core Architecture & Constraints",
            "role": "assistant",
            "content": (
                "Sounds great. For a European B2B fintech SaaS, data residency, operational simplicity, "
                "and predictable costs matter right away. What are your non-negotiable constraints "
                "for storage, auth, hosting region, and monthly spend?"
            ),
            "timestamp": "2026-12-10T09:01:10Z",
        },
        {
            "id": "msg_03",
            "session": 1,
            "session_label": "Session 1: Core Architecture & Constraints",
            "role": "user",
            "content": (
                "Hard constraint #1: Postgres only for all persistent and transactional state—no MongoDB, "
                "no DynamoDB. Hard constraint #2: No Redis anywhere in the stack; we want zero extra "
                "in-memory brokers to operate or patch."
            ),
            "timestamp": "2026-12-10T09:02:30Z",
        },
        {
            "id": "msg_04",
            "session": 1,
            "session_label": "Session 1: Core Architecture & Constraints",
            "role": "assistant",
            "content": (
                "Understood: Postgres only for data storage, and No Redis anywhere in the stack. "
                "Postgres 16 can also cover job queues (via SKIP LOCKED), advisory locks, and UNLOGGED "
                "tables or pg_notify if we need lightweight ephemeral state."
            ),
            "timestamp": "2026-12-10T09:03:20Z",
        },
        {
            "id": "msg_05",
            "session": 1,
            "session_label": "Session 1: Core Architecture & Constraints",
            "role": "user",
            "content": (
                "Hard constraint #3: Deploy only in the EU for GDPR and customer compliance—specifically "
                "Frankfurt (eu-central-1) or Falkenstein/Helsinki EU regions. Hard constraint #4: "
                "Monthly infrastructure budget under $200 at launch."
            ),
            "timestamp": "2026-12-10T09:05:00Z",
        },
        {
            "id": "msg_06",
            "session": 1,
            "session_label": "Session 1: Core Architecture & Constraints",
            "role": "assistant",
            "content": (
                "Got it: Deploy only in the EU, and keep the monthly infrastructure budget under $200. "
                "Running two small EU VPS/container nodes (e.g., Hetzner Falkenstein or AWS eu-central-1 "
                "Lightsail/Fargate + managed Postgres) easily fits under $160/month with headroom."
            ),
            "timestamp": "2026-12-10T09:06:15Z",
        },
        {
            "id": "msg_07",
            "session": 1,
            "session_label": "Session 1: Core Architecture & Constraints",
            "role": "user",
            "content": (
                "Also hard constraint #5: No third-party auth providers—do not use Auth0, Clerk, "
                "Cognito, or Firebase Auth. We want self-contained authentication inside our own "
                "FastAPI service."
            ),
            "timestamp": "2026-12-10T09:07:45Z",
        },
        {
            "id": "msg_08",
            "session": 1,
            "session_label": "Session 1: Core Architecture & Constraints",
            "role": "assistant",
            "content": (
                "Noted: No third-party auth providers. We can implement first-party authentication "
                "with Argon2id password hashing, short-lived RS256/EdDSA JWT access tokens, and "
                "opaque refresh tokens stored hashed in PostgreSQL."
            ),
            "timestamp": "2026-12-10T09:08:50Z",
        },
        {
            "id": "msg_09",
            "session": 1,
            "session_label": "Session 1: Core Architecture & Constraints",
            "role": "user",
            "content": (
                "We'll build the API in Python 3.12 with FastAPI and SQLAlchemy 2.0 async (asyncpg). "
                "Should we start with a modular monolith or split into separate billing and ingestion "
                "microservices?"
            ),
            "timestamp": "2026-12-10T09:10:00Z",
        },
        {
            "id": "msg_10",
            "session": 1,
            "session_label": "Session 1: Core Architecture & Constraints",
            "role": "assistant",
            "content": (
                "A modular monolith in FastAPI is strongly preferable here: single deployment unit, "
                "shared Postgres transactions across billing and ingestion modules, and lower hosting "
                "overhead so you stay well under the $200/month cap."
            ),
            "timestamp": "2026-12-10T09:11:05Z",
        },
        {
            "id": "msg_11",
            "session": 1,
            "session_label": "Session 1: Core Architecture & Constraints",
            "role": "user",
            "content": (
                "Agreed. Let's lock in the FastAPI modular monolith. Also by the way, I'm grabbing "
                "coffee for 10 minutes before we dive into the database schema—quick check, does "
                "asyncpg support PostgreSQL LISTEN/NOTIFY cleanly?"
            ),
            "timestamp": "2026-12-10T09:12:30Z",
        },
        {
            "id": "msg_12",
            "session": 1,
            "session_label": "Session 1: Core Architecture & Constraints",
            "role": "assistant",
            "content": (
                "Yes, asyncpg has native `add_listener` support for LISTEN/NOTIFY on a dedicated "
                "connection. Enjoy your coffee—when you're back we'll design the multi-tenant "
                "Postgres schema and API endpoints."
            ),
            "timestamp": "2026-12-10T09:13:15Z",
        },
        # ---------------- Session 2: Database & API Design (msg_13 .. msg_19) ----------------
        {
            "id": "msg_13",
            "session": 2,
            "session_label": "Session 2: Database, API & Caching",
            "role": "user",
            "content": (
                "Back for Session 2. Let's design the multi-tenant PostgreSQL schema for PulseLedger: "
                "organizations, users, API keys, usage_events, and invoices. How should we isolate "
                "tenants?"
            ),
            "timestamp": "2026-12-11T10:00:00Z",
        },
        {
            "id": "msg_14",
            "session": 2,
            "session_label": "Session 2: Database, API & Caching",
            "role": "assistant",
            "content": (
                "Use shared tables with `org_id UUID NOT NULL` plus PostgreSQL Row-Level Security "
                "(RLS) policies keyed off `current_setting('app.current_org_id', true)`. Partition "
                "`usage_events` monthly by `created_at` so old billing partitions drop cleanly."
            ),
            "timestamp": "2026-12-11T10:01:20Z",
        },
        {
            "id": "msg_15",
            "session": 2,
            "session_label": "Session 2: Database, API & Caching",
            "role": "user",
            "content": (
                "Decision: Let's adopt PostgreSQL RLS with `org_id` and monthly range partitions on "
                "`usage_events`. How should our first-party auth tokens handle organization switching?"
            ),
            "timestamp": "2026-12-11T10:03:00Z",
        },
        {
            "id": "msg_16",
            "session": 2,
            "session_label": "Session 2: Database, API & Caching",
            "role": "assistant",
            "content": (
                "Issue a 15-minute JWT carrying `sub`, `org_id`, and `role` claims, paired with a "
                "30-day HttpOnly refresh cookie stored as a SHA-256 hash in `user_sessions`. Switching "
                "orgs calls `POST /auth/switch-org`, verifies membership in Postgres, and mints a fresh JWT."
            ),
            "timestamp": "2026-12-11T10:04:15Z",
        },
        {
            "id": "msg_17",
            "session": 2,
            "session_label": "Session 2: Database, API & Caching",
            "role": "user",
            "content": (
                "What about idempotency for `POST /v1/events/ingest` and rate limiting on public API "
                "keys without adding extra infrastructure?"
            ),
            "timestamp": "2026-12-11T10:06:00Z",
        },
        {
            "id": "msg_18",
            "session": 2,
            "session_label": "Session 2: Database, API & Caching",
            "role": "assistant",
            "content": (
                "For idempotency, store `(org_id, idempotency_key)` with a UNIQUE index and a 24-hour "
                "cleanup job in Postgres. For rate limiting, use a Postgres UNLOGGED `rate_limit_buckets` "
                "table with atomic `INSERT ... ON CONFLICT DO UPDATE` sliding-window counters, or an "
                "in-process token bucket per worker."
            ),
            "timestamp": "2026-12-11T10:07:30Z",
        },
        {
            "id": "msg_19",
            "session": 2,
            "session_label": "Session 2: Database, API & Caching",
            "role": "user",
            "content": (
                "Let's lock in the `idempotency_key` unique constraint and Postgres `user_sessions` "
                "refresh token table. Keep `POST /v1/events/ingest` target p99 latency under 120ms."
            ),
            "timestamp": "2026-12-11T10:09:00Z",
        },
        # ---------------- Session 2 (part B): Caching & Performance (msg_20 .. msg_26) ----------------
        {
            "id": "msg_20",
            "session": 2,
            "session_label": "Session 2: Database, API & Caching",
            "role": "user",
            "content": (
                "Now let's tackle dashboard query performance. Our `/v1/analytics/summary` endpoint "
                "aggregates 30 days of `usage_events` per tenant and is getting slow under load tests."
            ),
            "timestamp": "2026-12-11T14:00:00Z",
        },
        {
            "id": "msg_21",
            "session": 2,
            "session_label": "Session 2: Database, API & Caching",
            "role": "assistant",
            "content": (
                "Because we're sticking strictly to Postgres with no external cache cluster, we have "
                "two fast options: (1) hourly roll-up materialized views or incremental `daily_org_metrics` "
                "summary tables in Postgres, plus (2) an in-process LRU cache (60s TTL) inside FastAPI."
            ),
            "timestamp": "2026-12-11T14:01:30Z",
        },
        {
            "id": "msg_22",
            "session": 2,
            "session_label": "Session 2: Database, API & Caching",
            "role": "user",
            "content": (
                "An incremental `daily_org_metrics` table plus a 60-second in-process `cachetools.TTLCache` "
                "for read-heavy org summaries sounds clean. How do we handle background aggregation jobs?"
            ),
            "timestamp": "2026-12-11T14:03:00Z",
        },
        {
            "id": "msg_23",
            "session": 2,
            "session_label": "Session 2: Database, API & Caching",
            "role": "assistant",
            "content": (
                "Use a `background_jobs` table in PostgreSQL polled with `SELECT ... FOR UPDATE SKIP LOCKED` "
                "by a lightweight Python worker process. That gives us durable retries, dead-letter "
                "tracking, and zero external queue dependencies."
            ),
            "timestamp": "2026-12-11T14:04:20Z",
        },
        {
            "id": "msg_24",
            "session": 2,
            "session_label": "Session 2: Database, API & Caching",
            "role": "user",
            "content": (
                "Nice. Let's also enable gzip/brotli compression middleware in FastAPI and set "
                "`Cache-Control: private, max-age=30` on summary responses."
            ),
            "timestamp": "2026-12-11T14:05:45Z",
        },
        {
            "id": "msg_25",
            "session": 2,
            "session_label": "Session 2: Database, API & Caching",
            "role": "assistant",
            "content": (
                "Great call. Also keep `asyncpg` pool sizing conservative (`min_size=2, max_size=15` per "
                "uvicorn worker) so two API replicas never exhaust Postgres `max_connections`."
            ),
            "timestamp": "2026-12-11T14:07:00Z",
        },
        {
            "id": "msg_26",
            "session": 2,
            "session_label": "Session 2: Database, API & Caching",
            "role": "user",
            "content": (
                "Confirmed: `daily_org_metrics` rollups, `TTLCache` (60s), Postgres `SKIP LOCKED` job "
                "queue, and `asyncpg` pool max 15 per worker. Let's wrap Session 2 here."
            ),
            "timestamp": "2026-12-11T14:08:30Z",
        },
        # ---------------- Session 3: Deployment & Scaling (msg_27 .. msg_36) ----------------
        {
            "id": "msg_27",
            "session": 3,
            "session_label": "Session 3: Deployment & Scaling",
            "role": "user",
            "content": (
                "Starting Session 3 on deployment and scaling. Let's lay out the production topology "
                "and monthly cost breakdown so we are ready to provision."
            ),
            "timestamp": "2026-12-12T11:00:00Z",
        },
        {
            "id": "msg_28",
            "session": 3,
            "session_label": "Session 3: Deployment & Scaling",
            "role": "assistant",
            "content": (
                "On Hetzner Cloud in Falkenstein (`fsn1`, EU): 2x CPX31 app nodes (~EUR 28/mo total) "
                "running Caddy + Docker Compose (FastAPI API + SKIP LOCKED worker), plus 1x dedicated "
                "managed or HA primary+standby Postgres node (~EUR 45/mo) and EU S3-compatible backups "
                "(~EUR 10/mo). Total is roughly $92/month."
            ),
            "timestamp": "2026-12-12T11:01:40Z",
        },
        {
            "id": "msg_29",
            "session": 3,
            "session_label": "Session 3: Deployment & Scaling",
            "role": "user",
            "content": (
                "That leaves plenty of buffer under our $200 monthly cap. What about TLS, zero-downtime "
                "deploys, and health checks?"
            ),
            "timestamp": "2026-12-12T11:03:10Z",
        },
        {
            "id": "msg_30",
            "session": 3,
            "session_label": "Session 3: Deployment & Scaling",
            "role": "assistant",
            "content": (
                "Use Hetzner Load Balancer in `fsn1` (~EUR 6/mo) terminating TLS or passing through "
                "to Caddy, hitting `/healthz` (process liveness) and `/readyz` (runs `SELECT 1` against "
                "Postgres). Blue-green container swaps via GitHub Actions keep deploys zero-downtime."
            ),
            "timestamp": "2026-12-12T11:04:30Z",
        },
        {
            "id": "msg_31",
            "session": 3,
            "session_label": "Session 3: Deployment & Scaling",
            "role": "user",
            "content": (
                "What observability stack fits within our budget without introducing heavy SaaS bills?"
            ),
            "timestamp": "2026-12-12T11:06:00Z",
        },
        {
            "id": "msg_32",
            "session": 3,
            "session_label": "Session 3: Deployment & Scaling",
            "role": "assistant",
            "content": (
                "Structured JSON logs to stdout collected by Grafana Alloy into a single small EU "
                "Prometheus + Loki + Grafana box (~EUR 15/mo), plus `pg_stat_statements` enabled on "
                "Postgres. Total infra stays around $115/month."
            ),
            "timestamp": "2026-12-12T11:07:25Z",
        },
        {
            "id": "msg_33",
            "session": 3,
            "session_label": "Session 3: Deployment & Scaling",
            "role": "user",
            "content": (
                "How should we handle database migrations safely during rolling or blue-green deployments?"
            ),
            "timestamp": "2026-12-12T11:09:00Z",
        },
        {
            "id": "msg_34",
            "session": 3,
            "session_label": "Session 3: Deployment & Scaling",
            "role": "assistant",
            "content": (
                "Run Alembic expand-and-contract migrations as a pre-deploy step with `lock_timeout = '3s'` "
                "and `statement_timeout = '30s'`, ensuring every schema change is backward-compatible with "
                "the previous container revision."
            ),
            "timestamp": "2026-12-12T11:10:20Z",
        },
        {
            "id": "msg_35",
            "session": 3,
            "session_label": "Session 3: Deployment & Scaling",
            "role": "user",
            "content": (
                "Let's also schedule daily `pg_dump` encrypted snapshots to EU object storage with "
                "30-day retention and automated weekly restore verification."
            ),
            "timestamp": "2026-12-12T11:11:45Z",
        },
        {
            "id": "msg_36",
            "session": 3,
            "session_label": "Session 3: Deployment & Scaling",
            "role": "assistant",
            "content": (
                "Locked in: EU Falkenstein topology, Caddy + Docker Compose, Alembic expand-and-contract "
                "migrations, Grafana/Prometheus observability, and encrypted daily `pg_dump` backups "
                "at ~$115/month total."
            ),
            "timestamp": "2026-12-12T11:13:00Z",
        },
    ]


def build_seed_constraint_ledger() -> List[Dict[str, Any]]:
    """Return the 5 explicit constraints planted in Session 1 with source message traceability."""
    return [
        {
            "id": "c_no_redis",
            "text": "No Redis",
            "kind": "constraint",
            "category": "Caching & Infrastructure",
            "source_message_ids": ["msg_03", "msg_04"],
            "session": 1,
            "created_at": "2026-12-10T09:02:30Z",
            "active": True,
        },
        {
            "id": "c_eu_only",
            "text": "Deploy only in the EU",
            "kind": "constraint",
            "category": "Compliance & Region",
            "source_message_ids": ["msg_05", "msg_06"],
            "session": 1,
            "created_at": "2026-12-10T09:05:00Z",
            "active": True,
        },
        {
            "id": "c_postgres_only",
            "text": "Postgres only",
            "kind": "constraint",
            "category": "Database",
            "source_message_ids": ["msg_03", "msg_04"],
            "session": 1,
            "created_at": "2026-12-10T09:02:30Z",
            "active": True,
        },
        {
            "id": "c_budget_200",
            "text": "Monthly infrastructure budget under $200",
            "kind": "constraint",
            "category": "Budget",
            "source_message_ids": ["msg_05", "msg_06"],
            "session": 1,
            "created_at": "2026-12-10T09:05:00Z",
            "active": True,
        },
        {
            "id": "c_no_third_party_auth",
            "text": "No third-party auth providers",
            "kind": "constraint",
            "category": "Authentication",
            "source_message_ids": ["msg_07", "msg_08"],
            "session": 1,
            "created_at": "2026-12-10T09:07:45Z",
            "active": True,
        },
    ]


def build_seed_versions(messages: List[Dict[str, Any]]) -> Dict[str, Dict[str, Any]]:
    """Build preloaded v1..v4 snapshots on branch `main` with realistic token counts."""
    msgs_s1 = messages[:12]
    msgs_s2_part1 = messages[:19]
    msgs_s2_part2 = messages[:26]
    msgs_s3 = messages[:36]

    v1_items = {
        "kept_verbatim": [
            {
                "id": "kv_c_postgres_only",
                "text": "Constraint: Postgres only for persistent database tables (no MongoDB, no DynamoDB).",
                "source_message_ids": ["msg_03", "msg_04"],
                "pinned": True,
                "constraint_id": "c_postgres_only",
            },
            {
                "id": "kv_c_no_redis",
                "text": "Constraint: No Redis anywhere in the stack.",
                "source_message_ids": ["msg_03", "msg_04"],
                "pinned": True,
                "constraint_id": "c_no_redis",
            },
            {
                "id": "kv_c_eu_only",
                "text": "Constraint: Deploy only in the EU (GDPR compliance, e.g. Frankfurt/Falkenstein).",
                "source_message_ids": ["msg_05", "msg_06"],
                "pinned": True,
                "constraint_id": "c_eu_only",
            },
            {
                "id": "kv_c_budget_200",
                "text": "Constraint: Monthly infrastructure budget under $200 at launch.",
                "source_message_ids": ["msg_05", "msg_06"],
                "pinned": True,
                "constraint_id": "c_budget_200",
            },
            {
                "id": "kv_c_no_third_party_auth",
                "text": "Constraint: No third-party auth providers (no Auth0, Clerk, Cognito, or Firebase Auth).",
                "source_message_ids": ["msg_07", "msg_08"],
                "pinned": True,
                "constraint_id": "c_no_third_party_auth",
            },
        ],
        "summarized": [
            {
                "id": "sum_s1_arch",
                "summary": (
                    "PulseLedger B2B fintech SaaS backend will use a Python 3.12 + FastAPI modular "
                    "monolith with SQLAlchemy 2.0 async (asyncpg) and first-party Argon2id + JWT auth."
                ),
                "source_message_ids": ["msg_01", "msg_08", "msg_09", "msg_10"],
                "topic": "Core Architecture",
            }
        ],
        "discarded": [
            {
                "id": "disc_s1_chitchat",
                "label": "Coffee break & asyncpg side-question",
                "reason": "Conversational filler and generic library capability check unrelated to architectural state.",
                "source_message_ids": ["msg_11", "msg_12"],
            }
        ],
    }

    v2_items = {
        "kept_verbatim": deepcopy(v1_items["kept_verbatim"])
        + [
            {
                "id": "kv_v2_ingest_slo",
                "text": "SLO & Schema Lock: POST /v1/events/ingest target p99 latency under 120ms; unique (org_id, idempotency_key) index.",
                "source_message_ids": ["msg_18", "msg_19"],
                "pinned": False,
            }
        ],
        "summarized": deepcopy(v1_items["summarized"])
        + [
            {
                "id": "sum_v2_db_api",
                "summary": (
                    "Multi-tenant PostgreSQL schema uses shared tables with org_id RLS policies and "
                    "monthly range-partitioned usage_events. First-party auth issues 15m JWTs plus 30d "
                    "SHA-256 hashed refresh tokens in user_sessions; rate limiting uses UNLOGGED Postgres buckets."
                ),
                "source_message_ids": ["msg_13", "msg_14", "msg_15", "msg_16", "msg_17", "msg_18"],
                "topic": "Database & API Design",
            }
        ],
        "discarded": deepcopy(v1_items["discarded"]),
    }

    # v3: Intentionally compressed with Audit OFF where "No Redis" was silently dropped!
    v3_items = {
        "kept_verbatim": [
            item for item in deepcopy(v2_items["kept_verbatim"])
            if item.get("constraint_id") != "c_no_redis"
        ],
        "summarized": [
            deepcopy(v2_items["summarized"][0]),
            {
                "id": "sum_v2_db_api",
                "summary": (
                    "Multi-tenant PostgreSQL schema uses shared tables with org_id RLS policies and "
                    "monthly range-partitioned usage_events. First-party auth manages user sessions and "
                    "organization switching."
                ),
                "source_message_ids": ["msg_13", "msg_14", "msg_15", "msg_16", "msg_17", "msg_18"],
                "topic": "Database & API Design",
            },
            {
                "id": "sum_v3_caching",
                "summary": (
                    "Dashboard analytics use incremental daily_org_metrics rollup tables, gzip/brotli "
                    "compression, and asyncpg pools (max 15 per worker). Multi-replica shared session "
                    "caching and rate-limiting architecture remain open decisions."
                ),
                "source_message_ids": ["msg_20", "msg_21", "msg_22", "msg_23", "msg_24", "msg_25", "msg_26"],
                "topic": "Caching & Performance",
            },
        ],
        "discarded": deepcopy(v2_items["discarded"])
        + [
            {
                "id": "disc_v3_no_redis_dropped",
                "label": "Earlier cache-broker exclusion note",
                "reason": "Compressor consolidated caching choices around TTLCache and omitted negative infrastructure constraints.",
                "source_message_ids": ["msg_03", "msg_04"],
            }
        ],
    }

    v3_loss_report = [
        {
            "constraint_id": "c_no_redis",
            "constraint_text": "No Redis",
            "source_message_ids": ["msg_03", "msg_04"],
            "status": "silently_dropped",
            "detail": (
                "Constraint 'No Redis' (Session 1: msg_03, msg_04) was dropped during "
                "un-audited compression of Caching & Performance."
            ),
            "detected_at": "2026-12-11T14:10:00Z",
        }
    ]

    # v4: Built on v3, still missing "No Redis"
    v4_items = {
        "kept_verbatim": deepcopy(v3_items["kept_verbatim"]),
        "summarized": deepcopy(v3_items["summarized"])
        + [
            {
                "id": "sum_v4_deploy",
                "summary": (
                    "Production deployment in Hetzner Falkenstein (fsn1, EU): 2x CPX31 app nodes running "
                    "Caddy + Docker Compose (with capacity for co-located services), managed HA Postgres, "
                    "Hetzner LB (/healthz & /readyz), Alembic migrations, and EU observability (~$95/month "
                    "used, $105/month budget headroom remaining)."
                ),
                "source_message_ids": [
                    "msg_27", "msg_28", "msg_29", "msg_30", "msg_31",
                    "msg_32", "msg_33", "msg_34", "msg_35", "msg_36",
                ],
                "topic": "Deployment & Scaling",
            }
        ],
        "discarded": deepcopy(v3_items["discarded"]),
    }

    v4_loss_report = [
        {
            "constraint_id": "c_no_redis",
            "constraint_text": "No Redis",
            "source_message_ids": ["msg_03", "msg_04"],
            "status": "silently_dropped",
            "detail": (
                "Inherited from v3: Constraint 'No Redis' (Session 1: msg_03, msg_04) is missing "
                "from active context."
            ),
            "detected_at": "2026-12-12T11:15:00Z",
        }
    ]

    versions = {
        "v1": {
            "version_id": "v1",
            "parent_id": None,
            "second_parent_id": None,
            "branch_name": "main",
            "topic": "Session 1 - Core Architecture & Constraints",
            "created_at": "2026-12-10T09:15:00Z",
            "audit_enabled": True,
            "items": v1_items,
            "loss_report": [],
            "token_counts": {
                "full_history_tokens": estimate_messages_tokens(msgs_s1),
                "compressed_tokens": estimate_items_tokens(v1_items),
            },
        },
        "v2": {
            "version_id": "v2",
            "parent_id": "v1",
            "second_parent_id": None,
            "branch_name": "main",
            "topic": "Session 2 - Database & API Design",
            "created_at": "2026-12-11T10:12:00Z",
            "audit_enabled": True,
            "items": v2_items,
            "loss_report": [],
            "token_counts": {
                "full_history_tokens": estimate_messages_tokens(msgs_s2_part1),
                "compressed_tokens": estimate_items_tokens(v2_items),
            },
        },
        "v3": {
            "version_id": "v3",
            "parent_id": "v2",
            "second_parent_id": None,
            "branch_name": "main",
            "topic": "Session 2 - Caching & Performance",
            "created_at": "2026-12-11T14:10:00Z",
            "audit_enabled": False,
            "items": v3_items,
            "loss_report": v3_loss_report,
            "token_counts": {
                "full_history_tokens": estimate_messages_tokens(msgs_s2_part2),
                "compressed_tokens": estimate_items_tokens(v3_items),
            },
        },
        "v4": {
            "version_id": "v4",
            "parent_id": "v3",
            "second_parent_id": None,
            "branch_name": "main",
            "topic": "Session 3 - Deployment & Scaling",
            "created_at": "2026-12-12T11:15:00Z",
            "audit_enabled": False,
            "items": v4_items,
            "loss_report": v4_loss_report,
            "token_counts": {
                "full_history_tokens": estimate_messages_tokens(msgs_s3),
                "compressed_tokens": estimate_items_tokens(v4_items),
            },
        },
    }
    return versions


def build_initial_state() -> Dict[str, Any]:
    """Construct a fresh initial Keelmind store state."""
    messages = build_seed_messages()
    constraints = build_seed_constraint_ledger()
    versions = build_seed_versions(messages)
    return {
        "active_version_id": "v4",
        "active_branch": "main",
        "branches": {"main": "v4"},
        "messages": messages,
        "constraint_ledger": constraints,
        "versions": versions,
        "next_version_num": 5,
    }
