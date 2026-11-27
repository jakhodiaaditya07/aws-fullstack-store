# NovaMarket — Full-Stack Mini E-Commerce Store (AWS EC2 Ready)

A complete full-stack web application built with **HTML/CSS/JavaScript** on the frontend and **Node.js + Express + SQLite** on the backend, ready to run live on a single **AWS EC2 Ubuntu server** behind **Nginx + PM2** (or Docker).

## Features

- **Storefront UI (`public/`)**: Responsive dark-mode storefront with live backend health indicator, category pills, search & price sorting, SVG product artwork, slide-over shopping cart, checkout with shipping/tax calculation, and order receipt confirmation.
- **Customer Accounts & Order Tracking**: Sign up / sign in with JWT authentication (`bcryptjs` password hashing) and view personal order history.
- **Admin Dashboard**: Role-protected admin panel to create/edit/delete products, monitor revenue & order metrics, and update order statuses (`pending` -> `processing` -> `shipped` -> `delivered` / `cancelled`, with automatic stock restoration on cancellation).
- **ACID SQLite Backend (`src/`)**: Atomic SQLite transactions (`better-sqlite3` in WAL mode) so server-side price calculations and stock decrements stay consistent.

## Project Structure

```text
aws-fullstack-store/
├── public/                 # Frontend (HTML, CSS, Vanilla JS)
│   ├── index.html
│   ├── styles.css
│   └── app.js
├── src/                    # Backend (Express + SQLite)
│   ├── config/env.js
│   ├── db/database.js
│   ├── db/seed.js
│   ├── middleware/auth.js
│   ├── routes/
│   │   ├── health.js
│   │   ├── auth.js
│   │   ├── products.js
│   │   └── orders.js
│   ├── app.js
│   └── server.js
├── deploy/
│   ├── ec2-setup.sh        # Automated Ubuntu EC2 setup (Node 20, PM2, Nginx)
│   └── nginx.conf          # Reverse proxy config (Port 80 -> 127.0.0.1:3000)
├── tests/api.test.js       # Integration tests using node:test
├── ecosystem.config.cjs    # PM2 process config
├── Dockerfile
├── docker-compose.yml
├── .env.example
└── package.json
```

---

## Option 1: Run Locally (Requires Node.js 18+)

```bash
cp .env.example .env
npm install
npm start
```

Open `http://localhost:3000` in your browser.

Run automated API tests:

```bash
npm test
```

### Demo Accounts (Seeded Automatically)

- **Admin**: `admin@novamarket.local` / `Admin123!ChangeMe` *(change in `.env` before going live)*
- **Customer**: `customer@novamarket.local` / `Customer123!`

---

## Option 2: Deploy Live on AWS EC2 (Ubuntu + Nginx + PM2)

### Step 1: Launch an EC2 Instance in AWS Console

1. Open **AWS Console -> EC2 -> Launch instance**.
2. Choose **Ubuntu Server 24.04 LTS** (or 22.04 LTS), instance type **`t2.micro`** or **`t3.micro`** (Free Tier eligible).
3. Select or create an **SSH Key Pair** (`.pem` file).
4. Under **Network settings (Security Group)**, allow:
   - **SSH (`22`)** from **My IP**
   - **HTTP (`80`)** from **Anywhere (`0.0.0.0/0`)**
   - **HTTPS (`443`)** from **Anywhere (`0.0.0.0/0`)** *(for SSL)*

### Step 2: Upload the Project to Your EC2 Instance

From your Windows PowerShell terminal (replace `your-key.pem` and `YOUR_EC2_PUBLIC_IP`):

```powershell
# Ensure your .pem permissions are restricted, then copy project to EC2:
scp -i C:\path\to\your-key.pem -r C:\Users\adity\.gemini\antigravity\scratch\aws-fullstack-store ubuntu@YOUR_EC2_PUBLIC_IP:~/aws-fullstack-store
```

*(Alternatively, push this folder to a GitHub repo and `git clone` it on the EC2 server.)*

### Step 3: SSH In and Run the Bootstrap Script

```bash
ssh -i /path/to/your-key.pem ubuntu@YOUR_EC2_PUBLIC_IP
cd ~/aws-fullstack-store
chmod +x deploy/ec2-setup.sh
./deploy/ec2-setup.sh
```

The script automatically installs **Node.js 20 LTS**, **PM2**, **Nginx**, generates a secure `JWT_SECRET` in `.env`, starts the backend on port `3000` with PM2 (auto-restarts on crash/reboot), and configures Nginx on port `80`.

### Step 4: Verify Your Live Website

Visit `http://YOUR_EC2_PUBLIC_IP` in your browser, or test the API:

```bash
curl http://YOUR_EC2_PUBLIC_IP/api/health
```

### Step 5: Add a Custom Domain + Free HTTPS (Recommended)

1. Point your domain's **DNS A record** to `YOUR_EC2_PUBLIC_IP`.
2. Update `server_name _;` in `/etc/nginx/sites-available/novamarket` to `server_name yourdomain.com;`.
3. Install free Let's Encrypt SSL via Certbot:

```bash
sudo apt-get install -y certbot python3-certbot-nginx
sudo certbot --nginx -d yourdomain.com
```

---

## Option 3: Deploy on AWS EC2 with Docker

If you prefer Docker on EC2:

```bash
cp .env.example .env
# Edit .env to set a strong JWT_SECRET and ADMIN_PASSWORD
docker compose up -d --build
```
