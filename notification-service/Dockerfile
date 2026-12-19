FROM python:3.11-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY notifier.py .
EXPOSE 8091
CMD ["python", "-u", "notifier.py"]
