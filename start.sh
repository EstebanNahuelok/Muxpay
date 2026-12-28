#!/bin/sh
# Container entry point: prepare the database, read the chain in the background, serve.
set -e
python backend/manage.py migrate --noinput

# The watcher restarts if it ever stops, so payments keep being read.
(while true; do python backend/manage.py watch || true; sleep 5; done) &

exec gunicorn server.wsgi --chdir backend --bind "0.0.0.0:${PORT:-8000}" --workers 2 --timeout 60
