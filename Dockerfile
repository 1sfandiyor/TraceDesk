FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt && useradd -m analyst
COPY tracedesk ./tracedesk
COPY artifacts ./artifacts
COPY web ./web
ENV TRACEDESK_DB=/home/analyst/desk.sqlite3 PYTHONDONTWRITEBYTECODE=1
USER analyst
EXPOSE 8000
CMD ["python", "-m", "uvicorn", "tracedesk.api:app", "--host", "0.0.0.0", "--port", "8000"]
