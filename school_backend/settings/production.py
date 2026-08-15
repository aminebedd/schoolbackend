from django.core.exceptions import ImproperlyConfigured
from decouple import config, UndefinedValueError


def require(name):
    """Read a required production variable, or fail loudly at import time.

    Production must never silently fall back to a development default — a
    missing variable has to stop the process, not boot a half-configured app.
    """
    try:
        value = config(name)
    except UndefinedValueError:
        raise ImproperlyConfigured(
            f'Missing required production environment variable: {name}'
        )
    if not str(value).strip():
        raise ImproperlyConfigured(
            f'Required production environment variable is empty: {name}'
        )
    return value


# ── Fail-fast checks ──────────────────────────────────────────────────────────
# These run BEFORE `from .base import *` on purpose: once DB_NAME is set, the
# PostgreSQL branch in base.py reads DB_USER / DB_PASSWORD with no default and
# would raise a bare UndefinedValueError before we could name the missing one.

_DEBUG = config('DEBUG', default=False, cast=bool)
if _DEBUG:
    raise ImproperlyConfigured('DEBUG must be False in production.')

_SECRET_KEY = require('SECRET_KEY')
if _SECRET_KEY.startswith('django-insecure-'):
    raise ImproperlyConfigured(
        'SECRET_KEY still uses the insecure development default '
        "(prefix 'django-insecure-'). Generate a new key for production."
    )

_ALLOWED_HOSTS = require('ALLOWED_HOSTS')
_DB_NAME = require('DB_NAME')
_DB_USER = require('DB_USER')
_DB_PASSWORD = require('DB_PASSWORD')

from .base import *  # noqa: E402

DEBUG = _DEBUG
SECRET_KEY = _SECRET_KEY
ALLOWED_HOSTS = [h.strip() for h in _ALLOWED_HOSTS.split(',') if h.strip()]

# Explicit PostgreSQL config — deliberately overrides the SQLite fallback in
# base.py so a missing variable can never route real data to a local file.
DATABASES = {
    'default': {
        'ENGINE': 'django.db.backends.postgresql',
        'NAME': _DB_NAME,
        'USER': _DB_USER,
        'PASSWORD': _DB_PASSWORD,
        'HOST': config('DB_HOST', default='localhost'),
        'PORT': config('DB_PORT', default='5432'),
    }
}

# WhiteNoise compressed static files
STORAGES = {
    "staticfiles": {
        "BACKEND": "whitenoise.storage.CompressedManifestStaticFilesStorage",
    },
}

# ── HTTPS / security ──────────────────────────────────────────────────────────

# Must come before SECURE_SSL_REDIRECT: Apache/Passenger terminates TLS, so
# without this Django sees every request as plain http and would redirect forever.
SECURE_PROXY_SSL_HEADER = ('HTTP_X_FORWARDED_PROTO', 'https')

SECURE_SSL_REDIRECT = True

# Deliberately short to start; raise gradually after go-live.
# INCLUDE_SUBDOMAINS and PRELOAD are intentionally left unset.
SECURE_HSTS_SECONDS = 3600

CSRF_TRUSTED_ORIGINS = config(
    'CSRF_TRUSTED_ORIGINS',
    default='https://yourdomain.dz'
).split(',')

SESSION_COOKIE_SECURE = True
CSRF_COOKIE_SECURE = True
X_FRAME_OPTIONS = 'DENY'
