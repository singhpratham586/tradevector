FROM node:22-bookworm-slim AS terminal
WORKDIR /src
COPY apps/web/package*.json ./
RUN npm ci --no-fund --no-audit
COPY apps/web/ ./
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

FROM debian:bookworm-slim AS native
RUN apt-get update && apt-get install -y --no-install-recommends g++ cmake make && rm -rf /var/lib/apt/lists/*
WORKDIR /src
COPY CMakeLists.txt ./
COPY engines/ engines/
COPY benchmarks/ benchmarks/
COPY tests/ tests/
RUN cmake -S . -B build -DCMAKE_BUILD_TYPE=Release && cmake --build build -j2 && ctest --test-dir build --output-on-failure

FROM python:3.13-slim-bookworm
WORKDIR /srv
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt && useradd --create-home terminal && mkdir state && chown terminal state
COPY --from=native /src/build/sweep.so build/sweep.so
COPY --from=terminal /src/out apps/web/out
COPY apps/api/ apps/api/
COPY engines/ engines/
COPY services/ services/
COPY packages/ packages/
COPY scripts/container.py scripts/container.py
COPY infrastructure/ infrastructure/
USER terminal
ENV PYTHONDONTWRITEBYTECODE=1
EXPOSE 8090
CMD ["python","scripts/container.py"]
