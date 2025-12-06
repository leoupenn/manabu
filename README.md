# AI Supertutor

An intelligent tutoring system with real-time voice interaction, timestamped drawing animations, LaTeX diagram rendering, and interactive explanations.

## Features

- **Real-time Voice Interaction**: Continuous listening with interruption support
- **Timestamped Drawing Animations**: Rough.js + GSAP for hand-drawn style animations synced with audio
- **LaTeX Rendering**: Clean, precise mathematical diagrams using KaTeX
- **Manim Backend**: Python service for generating mathematical animations
- **Image Upload**: Upload problem images via QR code or direct upload
- **Interactive Explanations**: Freeform drawing to highlight confusing parts
- **Adaptive Teaching**: AI tutor that adapts to student questions mid-explanation
- **Step-by-Step Solutions**: Detailed, structured explanations with synchronized drawings
- **User Authentication**: Secure login/register system with JWT tokens
- **History Management**: Save and review past problems and explanations

## Tech Stack

### Frontend
- **Next.js 14** with React, TypeScript, Tailwind CSS
- **Rough.js** - Hand-drawn style graphics
- **GSAP** - Animation platform for smooth drawing animations
- **Motion One** - Lightweight animation alternative
- **KaTeX** - LaTeX rendering
- **Socket.IO Client** - Real-time WebSocket communication

### Backend
- **Node.js/Express** - Main API server
- **Socket.IO** - WebSocket server for real-time communication
- **SQLite (better-sqlite3)** - Database for user accounts and history
- **JWT (jsonwebtoken)** - Authentication tokens
- **bcrypt** - Password hashing
- **GPT-4o (OpenAI)** - Conversational layer for greetings and simple questions, image analysis
- **Claude 3.5 Sonnet (Anthropic)** - Diagram generation with Rough.js JSON output
- **ElevenLabs API** - Text-to-speech (primary)
- **Kokoro TTS** - High-quality open-source TTS (fallback)
- **Google TTS** - Free backup TTS service
- **Python/FastAPI** - Manim diagram generation service (optional)

## Setup

### 1. Install Frontend Dependencies

```bash
npm install
```

### 2. Install Python Backend Dependencies

```bash
cd python-backend
pip install -r requirements.txt
```

### 3. Environment Variables

Create a `.env` file in the root:

```env
# AI Services (Required)
OPENAI_API_KEY=your_openai_api_key_here
ANTHROPIC_API_KEY=your_anthropic_api_key_here

# Voice Service
ELEVENLABS_API_KEY=your_elevenlabs_api_key_here

# Kokoro TTS (Optional - High-quality open-source TTS)
# Falls back to Google TTS if not configured
KOKORO_TTS_API_URL=http://localhost:8880/v1  # Self-hosted or hosted Kokoro API endpoint
KOKORO_TTS_VOICE=Heart  # Voice name (Heart, Bella, Michael, Fenrir, etc.)
KOKORO_TTS_LANGUAGE=en  # Language code (default: en)

# Server Configuration
PORT=3001
NEXT_PUBLIC_WS_URL=ws://localhost:3001
NEXT_PUBLIC_API_URL=http://localhost:3001

# Authentication (Required for login/history features)
JWT_SECRET=your-secret-key-change-in-production

# Python Backend (Optional)
PYTHON_SERVICE_URL=http://localhost:5000
```

### 4. Run the Application

You need **three** terminals:

**Terminal 1 - Next.js Frontend:**
```bash
npm run dev
```
Runs on http://localhost:3000

**Terminal 2 - Node.js Backend:**
```bash
npm run server
```
Runs on http://localhost:3001

**Terminal 3 - Python Backend:**
```bash
cd python-backend
python app.py
```
Or with uvicorn:
```bash
cd python-backend
uvicorn app:app --reload --port 5000
```
Runs on http://localhost:5000

## How It Works

### Timestamped Drawing System

1. **LLM generates explanation** with drawing cues embedded:
   - Format: `[@timestamp:type:data]`
   - Example: `[@2.5:stroke:{"path":[...]}]`

2. **Backend parses cues** and sends to frontend with explanation

3. **Frontend receives cues** and audio stream with timestamps

4. **AnimatedDrawing component**:
   - Tracks audio playback time
   - Draws strokes at exact timestamps using Rough.js
   - Animates with GSAP for smooth transitions
   - Syncs perfectly with spoken explanation

### Drawing Technologies

- **Rough.js**: Creates hand-drawn, sketchy appearance
- **GSAP**: Smooth animations and transitions
- **Motion One**: Lightweight alternative for React apps
- **Manim**: Python backend for complex mathematical animations

## Usage

1. **Create Account**: Navigate to `/login` to register or sign in
2. **Upload a Problem**: Use QR code or drag-and-drop
3. **Ask Questions**: Click "Start Listening" or type your question
4. **Watch Drawings**: See hand-drawn diagrams appear in sync with audio
5. **Highlight Confusion**: Press Space/P to pause, draw regions, then confirm
6. **Get Clarifications**: AI responds to your highlighted areas
7. **View History**: Access `/history` to review past problems and explanations

### Authentication & History

- All explanations are automatically saved to your history
- Each session contains all pages from a problem-solving session
- View, review, and delete past sessions from the History page
- Sessions are private to each user account

## Project Structure

```
manabu/
├── app/              # Next.js app directory
├── components/       # React components
│   ├── AnimatedDrawing.tsx  # Rough.js + GSAP drawing
│   └── ExplanationViewer.tsx
├── server/           # Express backend
│   ├── websocket.ts  # WebSocket with timestamped cues
│   └── python-bridge.ts
├── services/         # Business logic
│   └── pythonService.ts
├── lib/              # Utilities
│   └── drawingCueParser.ts
└── python-backend/   # Python/Manim service
    ├── app.py
    └── requirements.txt
```

## API Keys

- **OpenAI (GPT-4o)**: https://platform.openai.com/api-keys
- **Anthropic (Claude)**: https://console.anthropic.com/settings/keys
- **ElevenLabs**: https://elevenlabs.io/app/settings/api-keys

### Testing API Keys

**Test ElevenLabs API Key:**
```bash
node check-elevenlabs-key.js
```

**Test OpenAI API Key:**
```bash
node check-api-key.js
```

These scripts will verify that your API keys are:
- Set in the `.env` file
- Properly formatted
- Valid and working with the respective APIs

## License

MIT
