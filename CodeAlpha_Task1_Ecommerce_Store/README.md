# Task 1 — Simple E-commerce Store — ShopAlpha

A full-stack e-commerce application with a searchable product catalogue, product detail pages, guest and signed-in carts, registration/login, checkout, stock validation, and order history.

## Technology
- Frontend: HTML5, CSS3, vanilla JavaScript
- Backend: Node.js and Express.js
- Database: SQLite using Node's built-in `node:sqlite` module
- Authentication: bcryptjs password hashing and JSON Web Tokens

## Requirements
- Node.js **22.5 or newer** (Node 22 LTS recommended)
- VS Code (recommended)

> This project uses the built-in `node:sqlite` module. You do not need to install or configure a separate database server.

## Run in VS Code (Windows)
1. Extract the project folder.
2. Open this exact folder in VS Code: `task1-ecommerce-store`.
3. Open **Terminal → New Terminal**.
4. Check Node.js: `node -v`. It should show v22.5.0 or newer.
5. Install packages: `npm install`.
6. Start the server: `npm start`.
7. Open **http://localhost:3001** in Chrome.

The SQLite database is created automatically in this folder on first run and sample data is inserted automatically. Keep the terminal running while using the site. Press `Ctrl + C` to stop the server.

## Demo account
- Email: `demo@shopalpha.com`
- Password: `demo1234`

You can also register your own account from the app.

## Tests
Open a second terminal in this folder and run:
```bash
npm test
```

## Important notes
- This is an internship/learning project. Demo payment/checkout does not connect to a real payment gateway and does not charge money.
- Do not use real customer data or deploy publicly without production security review, HTTPS, secure secret management, rate limiting, and other hardening.
- The default JWT secret is for local development only. Set a long random `JWT_SECRET` environment variable before any public deployment.
- Database files are local runtime data and should not be committed to GitHub.

## Suggested GitHub repository name
`CodeAlpha_SimpleEcommerceStore`
