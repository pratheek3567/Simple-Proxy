# For a host that builds from a Dockerfile. Build it from this folder (Railway: Settings, Root Directory: /renderer).
# It runs a whole browser: give it 1 GB of memory or more (Railway's Free plan has half of that).
# Set there:  RENDER_KEY             a long random text (16 letters or more)
#             RENDER_PROXY           server.js, as http://address:port (not https: it's used as a proxy; in the same
#                                    Railway project: http://its-name.railway.internal:8080)
#             RENDER_PROXY_PASSWORD  the same as PROXY_PASSWORD on server.js
# In Simple Proxy: Settings, Technical, Page renderer: https://this-address/sp-render and RENDER_KEY.
FROM python:3.12-slim-bookworm
WORKDIR /app
ENV PYTHONUNBUFFERED=1 PLAYWRIGHT_BROWSERS_PATH=/browsers
COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt && playwright install --with-deps chromium && rm -rf /var/lib/apt/lists/*
COPY renderer.py ./
# An empty RENDER_HOST listens on every address, IPv4 and IPv6. Containers don't allow the browser's own sandbox.
ENV RENDER_HOST="" RENDER_NO_SANDBOX=1
RUN useradd --create-home app
USER app
EXPOSE 8770
# Hosts say in PORT which port they want.
CMD ["sh", "-c", "RENDER_PORT=${RENDER_PORT:-${PORT:-8770}} exec python renderer.py"]
