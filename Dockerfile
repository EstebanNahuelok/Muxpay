# One container: the built web app, the API and the watcher that reads the chain.

FROM node:22-slim AS web
WORKDIR /src
COPY frontend/package.json frontend/package-lock.json frontend/
RUN cd frontend && npm ci
COPY frontend frontend
# The panel deploys the vault from this prebuilt contract.
COPY contracts/wasm contracts/wasm
RUN cd frontend && npm run build

FROM python:3.12-slim
ENV PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1
WORKDIR /app
COPY requirements.txt .
RUN pip install -r requirements.txt
COPY muxpay muxpay
COPY backend backend
COPY --from=web /src/frontend/dist frontend/dist
COPY start.sh .
CMD ["sh", "start.sh"]
