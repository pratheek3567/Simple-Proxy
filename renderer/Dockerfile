# For a host that builds from a Dockerfile. Build it from this folder (Railway: Settings, Root Directory: /renderer).
# Memory: it's made to stay under 512 MB for ordinary pages, one at a time. The interactive browser (/stream) needs
# 1 GB or more; with less, set MAX_STREAMS=0. With 1 GB, RENDER_JS_MB=400 helps big sites such as Gmail.
# Set there:  RENDER_KEY             a long random text (16 letters or more)
#             RENDER_PROXY           server.js, as http://address:port (not https: it's used as a proxy; in the same
#                                    Railway project: http://its-name.railway.internal:8080)
#             RENDER_PROXY_PASSWORD  the same as PROXY_PASSWORD on server.js
# To use one address for everything, set UPSTREAM_PROXY_URL on server.js: all of the renderer's traffic goes that way too.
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
