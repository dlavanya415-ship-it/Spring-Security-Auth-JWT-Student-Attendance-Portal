#!/usr/bin/env bash
set -euo pipefail

# One-command test and package script for Student Attendance Portal JWT (Java 21 / Maven)
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "${SCRIPT_DIR}"

if ! command -v java >/dev/null 2>&1; then
  echo "Error: Java 21 is required but 'java' was not found on PATH." >&2
  exit 1
fi

if ! command -v mvn >/dev/null 2>&1; then
  echo "Error: Maven 3.9+ is required but 'mvn' was not found on PATH." >&2
  exit 1
fi

JAVA_MAJOR="$(java -version 2>&1 | awk -F'[".]' '/version/ {print ($2 == "1" ? $3 : $2); exit}')"
if [[ -z "${JAVA_MAJOR}" || "${JAVA_MAJOR}" -lt 21 ]]; then
  echo "Error: Java 21+ required (detected major version: ${JAVA_MAJOR:-unknown})." >&2
  exit 1
fi

# Generate an ephemeral in-memory secret if none is exported (never persisted to disk).
if [[ -z "${JWT_SECRET_BASE64:-}" ]]; then
  if command -v openssl >/dev/null 2>&1; then
    JWT_SECRET_BASE64="$(openssl rand -base64 32)"
    export JWT_SECRET_BASE64
    echo "Notice: Generated ephemeral in-memory JWT_SECRET_BASE64 for this run only."
  fi
fi

echo "==> Running JUnit 5 + MockMvc security suite, 60,000-record timing check, and packaging..."
mvn -B --no-transfer-progress clean package

echo ""
echo "==> Build & tests complete. Artifact:"
ls -lh target/student-attendance-portal-jwt-*.jar | grep -v original || true
