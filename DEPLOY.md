# Deployment Guide: SantaNote on Cloud Run & Cloud SQL

This guide explains how to build, deploy, and connect the SantaNote (North Pole Naughty-or-Nice Registry) application to a PostgreSQL database hosted on Google Cloud SQL using Cloud Run.

---

## 1. Database Integration Architecture

The application is designed to support two deployment environments seamlessly:
*   **Local Development (Sleigh-Mode)**: Uses a local SQLite database (`backend/dev.sqlite`) by default.
*   **Production (Cloud Run)**: Configured to use a PostgreSQL database. It optimizes performance and security by connecting to Cloud SQL via a **local Unix socket** when the `INSTANCE_CONNECTION_NAME` environment variable is present.

### How the Unix Socket Connection Works
When you configure Cloud Run to associate with a Cloud SQL instance:
1.  Google Cloud automatically runs a secure Cloud SQL Auth Proxy tunnel inside the Cloud Run environment.
2.  It mounts a Unix socket directory at `/cloudsql/INSTANCE_CONNECTION_NAME`.
3.  The database layer in [db.js](backend/db.js) detects `INSTANCE_CONNECTION_NAME` and configures the PostgreSQL client (`pg` via Knex) to connect directly via the Unix socket (`host: /cloudsql/PROJECT:REGION:INSTANCE`, `ssl: false`).
4.  Ensure the Cloud Run service's runtime service account has the **Cloud SQL Client** (`roles/cloudsql.client`) IAM role.

---

## 2. Step-by-Step Deployment

### Step 2.1: Build and Push the Docker Image to Artifact Registry
Ensure an Artifact Registry Docker repository exists (e.g., `northpole-repo` in `us-central1`), then submit the build using Google Cloud Build:

```bash
gcloud builds submit \
    --tag us-central1-docker.pkg.dev/YOUR_PROJECT_ID/northpole-repo/santa-note
```

### Step 2.2: Deploy to Cloud Run with Cloud SQL Integration

To deploy the service and attach your Cloud SQL instance, run:

```bash
gcloud run deploy santa-note \
    --image us-central1-docker.pkg.dev/YOUR_PROJECT_ID/northpole-repo/santa-note \
    --region us-central1 \
    --allow-unauthenticated \
    --set-cloudsql-instances YOUR_PROJECT_ID:us-central1:YOUR_CLOUDSQL_INSTANCE_NAME \
    --set-env-vars INSTANCE_CONNECTION_NAME="YOUR_PROJECT_ID:us-central1:YOUR_CLOUDSQL_INSTANCE_NAME",DB_USER="YOUR_DB_USER",DB_PASSWORD="YOUR_DB_PASSWORD",DB_NAME="YOUR_DB_NAME"
```

> [!NOTE]
> *   `--set-cloudsql-instances` (or `--add-cloudsql-instances` to append to existing attachments) mounts the Cloud SQL Unix socket inside the container at `/cloudsql/YOUR_PROJECT_ID:us-central1:YOUR_CLOUDSQL_INSTANCE_NAME`.
> *   `--platform managed` has been removed from `gcloud run deploy` (fully managed Cloud Run is the default).
> *   `--set-env-vars` replaces all existing environment variables on the service; use `--update-env-vars` if you want to preserve other variables or `--set-secrets` to source `DB_PASSWORD` from Secret Manager.

---

## 3. Database Migrations and Seeding
Upon startup, the container automatically:
1.  Executes any pending migrations using **Knex.js** (`await db.migrate.latest()`) to keep the Cloud SQL PostgreSQL schema up-to-date.
2.  Seeds initial North Pole Naughty-or-Nice mock data if the database tables are completely empty, facilitating immediate end-to-end smoke testing.

---

## 4. Alternative Configuration (Private IP Connection String)
If you prefer to connect over a Private IP using Direct VPC egress instead of the Cloud SQL Unix socket, omit `INSTANCE_CONNECTION_NAME`, attach `--network` / `--subnet`, and supply `DATABASE_URL`:

```bash
gcloud run deploy santa-note \
    --image us-central1-docker.pkg.dev/YOUR_PROJECT_ID/northpole-repo/santa-note \
    --region us-central1 \
    --allow-unauthenticated \
    --network YOUR_VPC_NETWORK \
    --subnet YOUR_VPC_SUBNET \
    --set-env-vars DATABASE_URL="postgresql://YOUR_DB_USER:YOUR_DB_PASSWORD@YOUR_DB_PRIVATE_IP:5432/YOUR_DB_NAME"
```
