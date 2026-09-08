# Deployment

The UI can be hosted on **Netlify**. The WhatsApp engine cannot.

`whatsapp-web.js` needs a long-running Node process, Chromium, disk for sessions, and a scheduler. Netlify is static hosting plus short-lived functions, so QR login, phone pairing, and scheduled sends will not work there.

## Architecture

- **Netlify**: React client
- **Node host** (Railway, Render, Fly.io, a VPS, or Docker): API + WhatsApp + cron
- **Neon**: Postgres via `DATABASE_URL` (never commit the connection string)

## 1. Neon database

Copy `.env.example` to `.env` on the API host and set:

```
DATABASE_URL=postgresql://USER:PASSWORD@HOST/DBNAME?sslmode=require
JWT_SECRET=<long random string>
FRONTEND_URL=https://your-app.netlify.app
CLIENT_URL=https://your-app.netlify.app
PORT=3001
NODE_ENV=production
```

Tables are created on server start. Do not put `DATABASE_URL` in client code or Netlify build settings except as a server secret on the API host.

## 2. Deploy the API

The API must keep `.sessions` on a persistent volume.

### Docker

```bash
docker compose up -d --build
```

`docker-compose.yml` reads `DATABASE_URL`, `JWT_SECRET`, and `FRONTEND_URL` from the environment.

### Node on a VM

```bash
npm run install:all
cd client && npm run build && cd ..
cd server && npm start
```

Chrome/Chromium must be installed. Set `PUPPETEER_EXECUTABLE_PATH` if it is not on the default path.

CORS is allowed for `FRONTEND_URL` and `CLIENT_URL` (comma-separated origins are supported).

## 3. Deploy the client on Netlify

1. Connect this repo to Netlify.
2. Build settings are in `netlify.toml` (`base`: `client`, `publish`: `dist`).
3. Set a **build** environment variable:

```
VITE_API_URL=https://your-api-host.example.com/api
```

Use the public HTTPS URL of the Node API, including `/api`. Rebuild after changing it; Vite inlines it at build time.

4. Site URL in Netlify should match `FRONTEND_URL` on the API.

Users open the Netlify URL, then connect WhatsApp with a QR code or phone pairing code. There is no email/password signup.

## Local development

```bash
cp .env.example .env   # set DATABASE_URL and JWT_SECRET
npm run install:all
npm run dev
```

Leave `VITE_API_URL` unset locally so Vite proxies `/api` to `http://localhost:3001`.
