"""Settings for a Muxpay server.

Configuration comes from the environment, or from `backend/.env` (see `.env.example`).
"""

import os
from pathlib import Path

import dj_database_url
from django.core.exceptions import ImproperlyConfigured

from muxpay.chain import NATIVE_TOKEN, RPC_URL

BASE_DIR = Path(__file__).resolve().parent.parent


def load_env_file(path: Path) -> None:
    """Reads KEY=VALUE lines into the environment without overriding what is already set."""
    if not path.exists():
        return
    for line in path.read_text(encoding="utf-8").splitlines():
        key, separator, value = line.partition("=")
        if separator and not key.strip().startswith("#"):
            os.environ.setdefault(key.strip(), value.strip())


def required(name: str) -> str:
    value = os.environ.get(name)
    if not value:
        raise ImproperlyConfigured(f"Set {name} in the environment or in backend/.env (see backend/.env.example)")
    return value


load_env_file(BASE_DIR / ".env")

SECRET_KEY = required("DJANGO_SECRET_KEY")
DEBUG = os.environ.get("DJANGO_DEBUG") == "1"
ALLOWED_HOSTS = os.environ.get("DJANGO_ALLOWED_HOSTS", "localhost,127.0.0.1").split(",")
# Render names the public host of a web service in this variable.
if os.environ.get("RENDER_EXTERNAL_HOSTNAME"):
    ALLOWED_HOSTS.append(os.environ["RENDER_EXTERNAL_HOSTNAME"])
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")

INSTALLED_APPS = [
    "django.contrib.contenttypes",
    "rest_framework",
    "billing",
]
MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "whitenoise.middleware.WhiteNoiseMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]
# Sent only over HTTPS, so a local run over plain HTTP is unaffected.
SECURE_HSTS_SECONDS = 0 if DEBUG else 30 * 24 * 3600

# The built web app (`npm run build`). When it exists, this server also serves it, so a
# deployment is one process; in development Vite serves it instead.
WEB_APP_DIR = BASE_DIR.parent / "frontend" / "dist"
if WEB_APP_DIR.exists():
    WHITENOISE_ROOT = WEB_APP_DIR
ROOT_URLCONF = "server.urls"
WSGI_APPLICATION = "server.wsgi.application"

# SQLite by default; a DATABASE_URL (as hosts like Render provide) selects Postgres.
SQLITE_URL = "sqlite:///" + str(os.environ.get("MUXPAY_DATABASE", BASE_DIR / "db.sqlite3")).replace("\\", "/")
DATABASES = {"default": dj_database_url.config(default=SQLITE_URL, conn_max_age=60)}
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"
USE_TZ = True
TIME_ZONE = "UTC"

REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": [],
    "DEFAULT_PERMISSION_CLASSES": ["billing.auth.HasVaultKey"],
    "DEFAULT_RENDERER_CLASSES": ["rest_framework.renderers.JSONRenderer"],
    "DEFAULT_PARSER_CLASSES": ["rest_framework.parsers.JSONParser"],
    "UNAUTHENTICATED_USER": None,
}

MUXPAY_RPC_URL = os.environ.get("MUXPAY_RPC_URL", RPC_URL)
MUXPAY_WEBHOOK_URL = os.environ.get("MUXPAY_WEBHOOK_URL", "")
MUXPAY_WEBHOOK_SECRET = os.environ.get("MUXPAY_WEBHOOK_SECRET", "")

# Assets the API accepts by code. Stellar assets use 7 decimals.
MUXPAY_TOKENS = {
    "XLM": NATIVE_TOKEN,
    "USDC": "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA",
}
