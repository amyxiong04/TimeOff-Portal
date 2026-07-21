# TimeOff Portal

A lightweight time-off portal for submitting requests, checking balances, and reviewing team availability.

Live demo: https://timeoff-portal-whuo.onrender.com/

Employees can create vacation, sick leave, personal day, and unpaid leave requests. Managers can review pending requests, approve or deny them, and see approved time away on a simple team calendar.

Demo login:

```text
Employee: amy.xiong@timeoff-portal.demo
Manager: alice.wu@timeoff-portal.demo
Password: TimeOff123!
```

Run locally:

```bash
npm install
npm run build
npm start
```

This app uses a small Node server with a Vite React frontend. Demo data is stored locally in JSON, so hosted data may reset after redeploys or server restarts.
