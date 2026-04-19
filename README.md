# TimeOff Portal

Simple time-off app for requests, balances, and team visibility.

## What it does

- sign in or create an account
- submit time-off requests
- track vacation, sick, personal, and unpaid balances
- view your own requests
- view the team timeline

## Tech

- Node.js backend in `server.js`
- React + Vite frontend in `src/`
- local JSON data in `data/db.json`

## Run it

```bash
npm run build
npm start
```

Open `http://localhost:3000`

## Frontend dev

Run these in separate terminals:

```bash
npm run server
npm run client
```

## Demo logins

Password for all demo accounts: `TimeOff123!`

- `amy.xiong@timeoff-portal.demo`
- `shawn.xiong@timeoff-portal.demo`
- `alice.wu@timeoff-portal.demo`
- `steven.xiong@timeoff-portal.demo`

## Reset demo data

Delete `data/db.json` and restart the app.
