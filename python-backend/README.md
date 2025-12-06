# Python Backend for Manim Diagram Generation

This service generates mathematical diagrams and animations using Manim.

## Setup

1. Install Python dependencies:
```bash
pip install -r requirements.txt
```

2. Install Manim (if not already installed):
```bash
pip install manim
```

3. Run the server:
```bash
python app.py
```

Or with uvicorn:
```bash
uvicorn app:app --reload --port 5000
```

## Environment Variables

- `PYTHON_SERVICE_URL`: URL of this service (default: http://localhost:5000)

## API Endpoints

- `GET /api/health` - Health check
- `POST /api/manim/generate` - Generate diagram/animation

## Integration

The Node.js backend connects to this service via HTTP. Make sure both services are running:
- Node.js backend: port 3001
- Python backend: port 5000

