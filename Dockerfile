# One container with MariaDB + API + built frontend, for a free demo host.
# ponytail: data lives inside the container, so it resets to the sample data on
# every restart. For real use, point DB_HOST at a hosted MariaDB or mount a disk.
FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends mariadb-server tzdata && rm -rf /var/lib/apt/lists/*
# Daily tokens restart at midnight in India, not UTC
ENV TZ=Asia/Kolkata
WORKDIR /app
COPY backend/package*.json backend/
RUN npm ci --prefix backend --omit=dev
COPY frontend/package*.json frontend/
RUN npm ci --prefix frontend
COPY . .
RUN npm run build --prefix frontend && rm -rf frontend/node_modules
CMD ["bash", "deploy/start.sh"]
