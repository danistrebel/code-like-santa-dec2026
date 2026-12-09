# SantaNote (santa-note)

This is a fullstack web application for managing Santa's Naughty-or-Nice list, child dossiers, and North Pole workshop SOPs, featuring a Vite-powered frontend and a Node.js backend with SQLite.

## Tech Stack

- **Frontend**: Vite, Vanilla JS, CSS
- **Backend**: Node.js, Express, Knex.js
- **Database**: 
  - **Local**: SQLite (`backend/dev.sqlite`)
  - **Production**: PostgreSQL (Google Cloud SQL)

## Project Structure

- `index.html`: Marketing page / Landing page
- `app.html`: Main application interface
- `src/`: Frontend source files
  - `marketing.js`/`marketing.css`: Logic and styles for the landing page
  - `app.js`/`app.css`: Logic and styles for the main application
- `backend/`: Backend source files
  - `server.js`: Express server entry point
  - `db.js`: Database configuration and helpers
  - `migrations/`: Database schema migrations
- `dist/`: Production build output

## Getting Started

### Development

To run both frontend and backend in development mode:
```bash
npm run dev
```

Or run them separately:
- Frontend: `npm run dev:frontend`
- Backend: `npm run dev:backend`

### Production

To build the frontend:
```bash
npm run build
```

To start the backend server:
```bash
npm run start
```

## Rules and Guidelines

- **Backend Separation**: Never put any UI code in the `backend/` modules.
- **Frontend Assets**: Ensure that JavaScript modules are correctly linked in `index.html` and `app.html`.
- **Testing**: Always run tests using `npm run test` when modifying Node.js files (if applicable).
