"""Settings for the test suite: fixed secrets, no webhook, nothing read from backend/.env."""

import os

os.environ.update(
    DJANGO_SECRET_KEY="test-secret",
    MUXPAY_API_KEY="test-key",
    MUXPAY_WEBHOOK_URL="",
    MUXPAY_WEBHOOK_SECRET="hook-secret",
)

from .settings import *  # noqa: E402, F403
