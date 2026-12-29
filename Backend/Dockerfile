FROM python:3.12-slim
WORKDIR /app
# requirements first, for layer caching
COPY api/requirements.txt api/requirements.txt
COPY tests/requirements.txt tests/requirements.txt
RUN pip install --no-cache-dir -r tests/requirements.txt
COPY . .
CMD ["sh", "-c", "python -m etl.pipeline --offline; uvicorn api.main:app --host 0.0.0.0 --port 8000"]
