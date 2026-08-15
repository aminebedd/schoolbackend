# cPanel Deployment Guide — ExcellenceSchool

## Overview

- **Backend** : Django 6 + PostgreSQL, hosted via cPanel "Setup Python App" (Passenger WSGI)
- **Frontend** : Next.js 16 static export (`out/` folder) uploaded to `public_html/`
- **API URL** : `https://yourdomain.dz/api/…` (configured in cPanel Python App)
- **Frontend URL** : `https://yourdomain.dz/`

---

## 1 — Backend Setup (Django)

### 1.1 Upload backend files

Upload the entire project root to your home directory (e.g. `/home/USERNAME/excellenceschool/`).  
**Do NOT upload to `public_html/`.**

```
/home/USERNAME/
  excellenceschool/        ← project root (this directory)
    manage.py
    passenger_wsgi.py
    school_backend/
    accounts/
    people/
    …
  public_html/             ← frontend only (see step 2)
```

### 1.2 Create PostgreSQL database in cPanel

1. cPanel → **MySQL Databases** (or PostgreSQL Databases if available) → create database
2. cPanel → **PostgreSQL Database Wizard** → create database + user → grant all privileges
3. Note the database name format: `cpanelusername_dbname`

### 1.3 Create .env file

Copy `.env.example` to `.env` and fill in real values:

```bash
cd /home/USERNAME/excellenceschool
cp .env.example .env
nano .env   # or use File Manager
```

Key values to set:
- `SECRET_KEY` — generate with: `python3 -c "import secrets; print(secrets.token_hex(50))"`
- `DB_NAME`, `DB_USER`, `DB_PASSWORD` — from step 1.2
- `ALLOWED_HOSTS` — your domain (e.g. `yourdomain.dz,www.yourdomain.dz`)
- `CORS_ALLOWED_ORIGINS` — your domain (e.g. `https://yourdomain.dz`)
- `CSRF_TRUSTED_ORIGINS` — same as CORS origins

### 1.4 Setup Python App in cPanel

1. cPanel → **Setup Python App**
2. Click **Create Application**
3. Fill in:
   - **Python version** : 3.11 (or latest available)
   - **Application root** : `excellenceschool`
   - **Application URL** : `yourdomain.dz/api` *(this mounts Django under /api)*
   - **Application startup file** : `passenger_wsgi.py`
   - **Application Entry point** : `application`
4. Click **Create**
5. Click **Open Terminal** (or SSH into the server)

### 1.5 Install dependencies

In the cPanel Python App terminal (virtual environment is auto-activated):

```bash
cd ~/excellenceschool
pip install -r requirements.txt
```

### 1.6 Run migrations and collect static

```bash
DJANGO_SETTINGS_MODULE=school_backend.settings.production python manage.py migrate
DJANGO_SETTINGS_MODULE=school_backend.settings.production python manage.py collectstatic --noinput
```

### 1.7 Create logs directory

```bash
mkdir -p ~/excellenceschool/logs
touch ~/excellenceschool/logs/django.log
```

### 1.8 Restart the Python App

cPanel → Setup Python App → click **Restart** next to your app.

---

## 2 — Frontend Setup (Next.js Static Export)

### 2.1 Build locally

On your development machine:

```bash
cd school_frontend

# Set production API URL
echo "NEXT_PUBLIC_API_URL=https://yourdomain.dz" > .env.production

npm install
npm run build
```

This generates `school_frontend/out/` — the static site files.

### 2.2 Upload to public_html

Upload the **contents** of `school_frontend/out/` to `public_html/`:

```
public_html/
  index.html
  login/
    index.html
  admin/
    dashboard/
      index.html
    students/
      index.html
    …
  _next/
    static/
      …
```

### 2.3 Create .htaccess in public_html

Copy `school_frontend/public_html.htaccess` to `public_html/.htaccess`:

This file enables Apache mod_rewrite rules for client-side routing (SPA fallback).

```bash
# On the server, create the .htaccess:
cp ~/school_frontend/public_html.htaccess ~/public_html/.htaccess
```

Or create it manually with File Manager using the contents of `school_frontend/public_html.htaccess`.

---

## 3 — Verify Deployment

1. Visit `https://yourdomain.dz` → should redirect to `/login`
2. Log in as admin (`admin@excellence.dz`) → should reach admin dashboard
3. Log in as finance (`finance@excellence.dz`) → should reach admin dashboard with finance tab
4. Test student/class detail pages (hard refresh on `/admin/students/123/` should load correctly)
5. Check API: `https://yourdomain.dz/api/auth/login/` should return 405 (GET not allowed)

---

## 4 — Environment Variables Reference

| Variable | Required | Description |
|---|---|---|
| `SECRET_KEY` | ✓ | Django secret key (50+ random chars) |
| `DEBUG` | ✓ | `False` in production |
| `ALLOWED_HOSTS` | ✓ | Comma-separated hostnames |
| `DB_NAME` | ✓ | PostgreSQL database name |
| `DB_USER` | ✓ | PostgreSQL username |
| `DB_PASSWORD` | ✓ | PostgreSQL password |
| `DB_HOST` | | Default: `localhost` |
| `DB_PORT` | | Default: `5432` |
| `CORS_ALLOWED_ORIGINS` | ✓ | Frontend origin(s) |
| `CSRF_TRUSTED_ORIGINS` | ✓ | Same as CORS origins |
| `EMAIL_HOST_USER` | | Gmail for OTP emails |
| `EMAIL_HOST_PASSWORD` | | Gmail App Password |

---

## 5 — Security Notes

- Finance page is restricted to `is_super_admin=True` users only (enforced in Django API + frontend)
- `admin@excellence.dz` has `is_super_admin=False`
- `finance@excellence.dz` has `is_super_admin=True`
- JWT tokens are stored in `localStorage` — use HTTPS in production
- `SECRET_KEY` must be a strong random value (never commit to git)
- `DEBUG=False` MUST be set in production
