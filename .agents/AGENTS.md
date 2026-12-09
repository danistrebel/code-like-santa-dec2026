# General Behavior Rules

## Frontend Asset Verification
Whenever creating, dividing, or updating HTML pages, entry points, or view templates in a web application:
1. **Verify Asset Connections**: Explicitly double-check that every required JavaScript (`<script type="module" src="...">`) and CSS (`<link rel="stylesheet" href="...">`) file is correctly linked and referenced within the HTML code.
2. **Review Multi-Page Layouts**: For multi-page projects (e.g. Vite multi-page apps), ensure each page (such as `app.html` or `dashboard.html`) links to its dedicated script file. Do not assume pages automatically share logic unless explicitly designed to do so.

## Node.js Testing
Make sure you always test the node files with `npm run test`.
