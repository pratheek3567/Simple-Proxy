# For a host that builds from a Dockerfile. Build it from this folder (Railway: Settings, Root Directory: /adapter).
# Set there:     ADAPTER_KEY    a long random text (16 letters or more)
#                PORT           8765 (so the address below is right)
# On server.js:  ADAPTER_URL    this one's address (in the same Railway project: http://its-name.railway.internal:8765)
#                ADAPTER_KEY    the same text
#                ADAPTER_HOSTS  the sites, like "example.com cdn.example.net". While this isn't running, they don't open.
# If server.js has UPSTREAM_PROXY_URL and PROXY_AUTH_..., set the same ones here.
FROM python:3.12-slim-bookworm
WORKDIR /app
COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY adapter.py managed_fetch.py ./
# An empty ADAPTER_HOST listens on every address, IPv4 and IPv6.
ENV PYTHONUNBUFFERED=1 ADAPTER_HOST=""
RUN useradd --create-home app
USER app
EXPOSE 8765
# Hosts say in PORT which port they want.
CMD ["sh", "-c", "ADAPTER_PORT=${ADAPTER_PORT:-${PORT:-8765}} exec python adapter.py"]
