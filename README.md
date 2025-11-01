# Banking Application - CSRF Lab

A simple banking application designed for demonstrating Cross-Site Request Forgery (CSRF) attacks in a controlled educational environment.

## Features

- User authentication (login/logout)
- Account balance viewing
- Money transfers between users
- Transaction history
- **Intentionally vulnerable to CSRF attacks** (no CSRF protection implemented)

## Setup Instructions

### 1. Install Dependencies

```bash
npm install
```

### 2. Run the Application

```bash
npm start
```

Or:

```bash
node server.js
```

The application will be available at `http://localhost:5000`

### 3. Default User Accounts

The application comes with three pre-configured user accounts:

| Username | Password | Initial Balance |
|----------|----------|-----------------|
| alice    | password123 | $1,500.00 |
| bob      | password123 | $1,000.00 |
| charlie  | password123 | $500.00  |

## Application Structure

- `server.js` - Main Express.js application with routes and database logic
- `views/` - EJS templates (login, dashboard, transfer)
- `bank.db` - SQLite database (created automatically on first run)
- `package.json` - Node.js dependencies

## Routes

- `/` - Redirects to login or dashboard
- `/login` - Login page
- `/logout` - Logout and clear session
- `/dashboard` - View balance and transaction history
- `/transfer` - Transfer money between users (CSRF vulnerable)

## CSRF Vulnerability

The `/transfer` endpoint is intentionally vulnerable to CSRF attacks because:

1. **No CSRF token validation** - The transfer form does not include or validate CSRF tokens
2. **Session-based authentication only** - Relies solely on session cookies without additional verification
3. **State-changing operation** - Transfers modify user balances without verifying request origin

### How to Demonstrate CSRF

1. Log in as a user (e.g., `alice`)
2. Visit the transfer page and observe the form
3. Create a malicious HTML page that submits a form to the transfer endpoint
4. Demonstrate how a user could be tricked into executing unwanted transfers

## Educational Purpose

This application is designed for educational purposes to teach:
- CSRF attack vectors
- The importance of CSRF protection
- How state-changing operations should be protected
- Defense mechanisms (CSRF tokens, SameSite cookies, etc.)

## Security Note

⚠️ **This application is intentionally insecure and should ONLY be used in a controlled educational environment. Do NOT deploy this to production or expose it to untrusted networks.**

