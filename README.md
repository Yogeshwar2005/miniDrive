# miniDrive

A Google Drive-style secure file management app: hierarchical folders, file upload/download/move/rename/delete, and OTP-gated JWT authentication, built with React (Vite) on the frontend and Express + PostgreSQL on the backend.

## Features

- Recursive folder tree (create, rename, delete, navigate via breadcrumbs)
- File upload, download, move between folders, delete
- JWT authentication with mandatory email-based OTP verification (Nodemailer)
- Passwords hashed with bcrypt
- Per-user data isolation - every query is scoped to the authenticated owner

## Tech Stack

**Frontend:** React 19, React Router, Vite, react-hot-toast, jwt-decode
**Backend:** Node.js, Express 5, PostgreSQL (`pg`), JWT (`jsonwebtoken`), bcrypt, Nodemailer

## Repository Structure

```
.
├── backend/
│   ├── index.js               # Express app entry point, route mounting
│   ├── db/pool.js              # PostgreSQL connection pool
│   ├── middleware/auth.js      # JWT verification middleware
│   ├── controllers/
│   │   ├── userController.js   # Register, login (triggers OTP)
│   │   ├── otpController.js    # OTP generation, in-memory store, verification
│   │   ├── fileController.js   # Upload, list, move, delete files
│   │   └── folderController.js # Create, rename, delete folders; folder tree/path
│   └── routes/                 # Route definitions per resource
├── frontend/
│   └── src/
│       ├── pages/               # Home, Login, Register, VerifyOtp, Dashboard
│       ├── components/FolderTree.jsx  # Recursive folder/file tree UI
│       └── App.jsx              # Router setup
├── package.json                 # Backend deps (see note below)
└── frontend/package.json        # Frontend deps (see note below)
```

## Setup

### Prerequisites

- Node.js
- PostgreSQL running locally (or accessible via connection string)
- A Gmail account with an [App Password](https://support.google.com/accounts/answer/185833) for sending OTP emails via Nodemailer

### Known dependency split (read before installing)

`react-router-dom`, `react-hot-toast`, and `jwt-decode` are listed in the **root** `package.json` rather than `frontend/package.json`, even though they're only imported inside `frontend/src/`. Running `npm install` inside `frontend/` alone will **not** install them, and the app will fail to build. Until this is fixed upstream, install from the repo root first:

```bash
npm install          # installs backend deps + the misplaced frontend deps
cd frontend
npm install           # installs the rest of the frontend deps (react, vite, etc.)
```

### Database

No schema/migration file is committed to the repo. Create the following tables manually before running the backend (inferred from the queries in `controllers/`):

```sql
CREATE TABLE users (
  id SERIAL PRIMARY KEY,
  fname VARCHAR(255) NOT NULL,
  lname VARCHAR(255) NOT NULL,
  age INTEGER,
  phonenumber VARCHAR(20),
  email VARCHAR(255) UNIQUE NOT NULL,
  password TEXT NOT NULL
);

CREATE TABLE folders (
  id SERIAL PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  owner_id INTEGER REFERENCES users(id),
  parent_folder_id INTEGER REFERENCES folders(id)  -- self-referencing, NULL = root folder
);

CREATE TABLE files (
  id SERIAL PRIMARY KEY,
  owner_id INTEGER REFERENCES users(id),
  folder_id INTEGER REFERENCES folders(id),         -- NULL = root level
  name VARCHAR(255) NOT NULL,
  size VARCHAR(50),
  type VARCHAR(100),
  uploaddate TIMESTAMP,
  content TEXT                                       -- base64 data URL, stored inline
);
```

### Environment variables

Create `backend/.env` (gitignored, not committed) with:

```
PORT=3000

DB_USER=your_pg_user
DB_HOST=localhost
DB_NAME=minidrive
DB_PASSWORD=your_pg_password
DB_PORT=5432

JWT_SECRET=your_jwt_secret
JWT_EXPIRES_IN=1h

EMAIL_ID=your_gmail_address@gmail.com
EMAIL_PASSWORD=your_gmail_app_password
```

### Run

```bash
# Backend (from repo root)
npm run dev              # starts Express on PORT

# Frontend (in a separate terminal)
cd frontend
npm run dev               # starts Vite dev server
```

The frontend calls the backend at a hardcoded `http://localhost:3000` (see `API_BASE` in `Dashboard.jsx` and the `fetch` calls in `Login.jsx`/`Register.jsx`/`VerifyOtp.jsx`) - no environment-based API URL, so both must run on their default ports for the app to work out of the box.

## Authentication Flow

1. **Register** (`POST /users/register`) - creates a user with a bcrypt-hashed password.
2. **Login** (`POST /users/login`) - verifies email/password, then triggers an OTP email; does **not** issue a token yet.
3. **Verify OTP** (`POST /otp/verify-otp`) - checks the OTP against an in-memory store, and if valid, issues a JWT signed with `JWT_SECRET`.
4. The frontend stores the JWT in `localStorage` and attaches it as `Authorization: Bearer <token>` on every subsequent request; `middleware/auth.js` verifies it and attaches `req.user` for the controllers to scope queries by `owner_id`.

## API Reference

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| POST | `/users/register` | – | Create a new user |
| POST | `/users/login` | – | Verify credentials, send OTP |
| POST | `/otp/send-otp` | – | Resend OTP for an email |
| POST | `/otp/verify-otp` | – | Verify OTP, issue JWT |
| POST | `/files/upload` | ✓ | Upload a file (base64 content, optional `folderId`) |
| GET | `/files?folderId=` | ✓ | List files at root or in a folder |
| PATCH | `/files/:id/move` | ✓ | Move a file to another folder |
| DELETE | `/files/:id` | ✓ | Delete a file |
| POST | `/folders` | ✓ | Create a folder (optional `parentFolderId`) |
| GET | `/folders/root` | ✓ | List root-level folders and files |
| GET | `/folders/tree` | ✓ | Full recursive folder/file tree for the user |
| GET | `/folders/:id` | ✓ | Folder contents + breadcrumb path |
| PATCH | `/folders/:id` | ✓ | Rename a folder |
| DELETE | `/folders/:id` | ✓ | Delete a folder (must be empty - no subfolders or files) |

Note: there is no rename endpoint for files, only folders.

## Security

**Verified protections:**
- **IDOR** - every file/folder query filters by `owner_id` derived from the verified JWT (`req.user.id`), never from client-supplied data, so users cannot read, move, rename, or delete another user's files or folders by guessing IDs.
- **SQL injection** - all queries use parameterized placeholders (`$1`, `$2`, ...) via `pg`; no string-concatenated SQL anywhere in the codebase.
- **Password storage** - bcrypt with a cost factor of 10, never stored or logged in plaintext.

**Known gaps** (documented, not yet fixed):
- **JWT storage** - the token is stored in `localStorage` (`Login.jsx`/`VerifyOtp.jsx`/`Dashboard.jsx`), which is readable by any JavaScript running on the page, making it vulnerable to XSS token theft. An httpOnly cookie would not be readable by client-side JS.
- **OTP generation** - `Math.floor(100000 + Math.random() * 900000)` in `otpController.js` uses `Math.random()`, which is not cryptographically secure and is in principle predictable. A CSPRNG (e.g. Node's `crypto.randomInt`) would be the fix.
- **OTP storage** - kept in an in-memory JS object (`otpStore` in `otpController.js`), so it resets on server restart and won't work across multiple server instances; a persistent store (Redis, DB table with TTL) would be needed for production.
- **CORS** - configured as `origin: "*"` in `backend/index.js`, allowing any origin to call the API. Should be restricted to the deployed frontend's origin.
- **Rate limiting** - none on `/users/login`, `/otp/send-otp`, or `/otp/verify-otp`, so OTP brute-forcing (6-digit code, 1-minute expiry) or credential stuffing isn't throttled.
- **File storage** - uploaded files are base64-encoded and stored directly as `TEXT` in the `files.content` column rather than in object storage (S3, GCS, disk) with a reference stored in the DB. Works for small demo files but doesn't scale and bloats the database.
- **No route guard component** - auth checks (`if (!user) return null`, redirect on missing token) are re-implemented inline per page (`Dashboard.jsx`, `Login.jsx`) rather than via a shared `ProtectedRoute` wrapper, so it's easy to add a new page and forget the check.

## Known Issues

- Frontend dependency split described above (root vs. `frontend/package.json`).
- `@sendgrid/mail` is listed as a dependency but never imported or used anywhere - `nodemailer` handles all email sending. Dead dependency.
- `otpRoutes.js` contains unreachable code after a `return` statement in the `/verify-otp` handler (a leftover `res.status(200).json(...)` referencing an out-of-scope `user` variable). Harmless since it's unreachable, but should be removed.
- Registration restricts email addresses to `@gmail.com` (`Register.jsx`) - enforced only on the frontend, not the backend, and is a hardcoded business-logic restriction rather than a configurable domain allowlist.
- No pagination on file/folder listing endpoints - all files/folders for a user are returned in a single response.

## Future Improvements

- Move file storage to object storage (S3/GCS) instead of inline DB blobs
- Replace `localStorage` JWT storage with httpOnly cookies
- Add rate limiting on auth/OTP endpoints
- Replace `Math.random()` OTP generation with a CSPRNG
- Move OTP storage to a persistent, TTL-capable store (Redis)
- Add a shared `ProtectedRoute` component instead of per-page auth checks
- Add pagination for large folders
- Fix the frontend dependency declarations