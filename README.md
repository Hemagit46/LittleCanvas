# LittleCanvas

Children Creative Art Showcase & Parent Community Portal

## Run locally

Use the latest Node 24 LTS (24.2 or newer for import.meta.main) and npm. Run `npm ci` at the project root. The lockfile is shared by the frontend and backend. Create a private .env file at the root with these keys. Replace placeholders locally.

```dotenv
MONGODB_URI=mongodb://127.0.0.1:27017/littlecanvas
CLOUDINARY_URL=cloudinary://API_KEY:API_SECRET@CLOUD_NAME
JWT_SECRET=REPLACE_ME
CLIENT_ORIGIN=http://localhost:5173
PORT=4000
```

Use a running MongoDB server or Atlas and a dedicated Cloudinary product environment. Generate a unique secret with `node -p "require('crypto').randomBytes(48).toString('hex')"` and store it privately. Run `npm start` and `npm run dev` in separate terminals. Visit http://localhost:5173. Keep port 4000 for the local Vite proxy. Leave VITE_API_URL unset locally. Use the exact browser origin including the port, without a trailing slash. The API rejects mismatched browser origins.

Four synthetic examples with fictional nicknames are inserted on startup if missing. They are static assets available in the offline preview and never contain user uploads. Rejection removes an example from the connected gallery only. Admin upload totals exclude samples. Report counts include all open reports.

Register a parent account. Verify the identity and ownership of the intended administrator independently before running `node server.js --promote your@email.example` in a trusted backend shell connected to the intended database. Log back in. Registration cannot grant admin privileges.

## Verification

- `npm test` runs validation, counts and Express route tests with in-memory fixtures and a simulated image provider. These tests require loopback networking and do not connect to a database.
- `npm run build` builds dist using Vite's native config loader. `npm audit` needs access to the npm advisory registry. Resolve findings and review the lockfile before release.
- Optional live test only on a disposable instance. Set TEST_API to the full API base ending in /api, TEST_ADMIN to a test administrator email, TEST_PASSWORD to its password and TEST_DISPOSABLE to yes in the test process environment. Run `npm test`. This creates an account and child, uploads a real file, tests moderation and removes its own test artwork. Never point it at production. Unset those variables afterward.
- For staging, use two parent accounts and an administrator. Verify anonymous and unrelated requests to /api/image/ID return 404 for pending and rejected uploads, including after approval is reversed. Confirm owner and admin access, no image provider URLs in responses and no unsigned delivery from Cloudinary. Check for old public copies independently. Test suspension, logout, report resolution and nickname privacy. Test the menu, login, file picker, moderation dialog and keyboard at phone and desktop sizes.

## Deployment

1. Review Git status and history before pushing. Keep .env files, private keys, credentials and .npmrc outside Git. Ignore rules do not untrack previously committed files. Rotate any exposed credentials. Commit package-lock.json. Keep secrets out of public/ and all VITE_ variables.
2. Deploy render.yaml from the repository root as a Render web service. Use Node 24, npm ci, npm start and the platform PORT. Provide MONGODB_URI, CLOUDINARY_URL and CLIENT_ORIGIN (exact HTTPS Vercel production origin). The blueprint generates JWT_SECRET for a new service. Preserve the existing secret on an existing service. Allow Render outbound access in Atlas. Verify /api/health returns HTTP 200. It checks database connectivity only.
3. Configure Vercel for the same root, Node 24, Vite, npm ci, npm run build and dist. Set only VITE_API_URL to https://YOUR-SERVICE.onrender.com/api before building. Rebuild after changing it. Hash navigation needs no rewrite. Use a separate staging API for preview origins. Verify the actual frontend origin, preflight, login, upload and moderation after deployment.
4. Run the checks above before opening registration. No deployment is performed by local builds.

## Privacy and limits

JWTs last four hours in sessionStorage. Logout, suspension and password changes invalidate existing sessions on the server. A failed logout request only clears the local session. Gallery comments and their parent display names are public. Forum threads require login. Nickname privacy does not redact free text or images. Removing a child profile leaves its artwork under a generic name. Use nonidentifying nicknames, review images for identifying information and avoid sharing locations or faces.

Uploads must be single-frame JPEG, PNG or WebP up to 5 MiB and 24 megapixels. The API re-encodes to WebP, strips metadata and uses authenticated Cloudinary storage. It proxies signed provider requests after checking current permissions. Rejection prevents future API access but cannot recall previously saved copies.

Feed reads are unpaginated, comments and likes embedded and rate limits process-local. Plan capacity, backups, account recovery, email verification, privacy and consent procedures, retention and moderation coverage before handling real children's data.

## 🚀 Live Demo

**Live Website:** https://littlecanvas-depolyment-qw6nmo3si-hemagit46.vercel.app

**Backend:** https://littlecanvas-y33z.onrender.com

**GitHub Repository:** https://github.com/Hemagit46/LittleCanvas

## 📸 Project Screenshots

### Homepage

![Homepage](screenshots/01_Homepage.png)

### User Registration

![Registration](screenshots/02_Registration.png)

### User Login

![Login](screenshots/03_Login.png)

### Art Gallery

![Art Gallery](screenshots/04_Art_Gallery.png)

### Create Art Post

![Create Art Post](screenshots/05_Create_Art_Post.png)

### Submitted Artwork

![Submitted Artwork](screenshots/06_Submitted_Art_Post.png)

### Data Persistence

![Data Persistence](./screenshots/07_Data_Persistence.png)

### Backend Deployment

![Backend Deployment](./screenshots/08_Render_Backend.png)

### Frontend Deployment

![Frontend Deployment](./screenshots/09_Vercel_Deployment.png)
