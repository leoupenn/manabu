# Architecture: Timestamped Drawing System

## Overview

The system now uses a timestamped token stream architecture similar to OpenAI's Realtime API, where the LLM emits "cue points" that specify exactly when drawing strokes should appear, synchronized with audio playback.

## Tech Stack

### Frontend Drawing
- **Rough.js** (v4.6.6): Hand-drawn, sketchy style graphics
- **GSAP** (v3.12.5): Professional animation platform
- **Motion One** (v11.11.1): Lightweight React-friendly alternative

### Backend Diagram Generation
- **Python/FastAPI**: REST API for Manim requests
- **Manim Community Edition**: Mathematical animation engine
- **SymPy**: Symbolic mathematics library

## How Timestamped Cues Work

### 1. LLM Response Format

The LLM generates explanations with embedded drawing cues:

```
Let me explain this step by step.

[@0.5:stroke:{"path":[{"x":100,"y":100},{"x":200,"y":150}],"style":"hand-drawn"}]
First, we identify the problem.

[@2.0:diagram:{"latex":"x^2 + y^2 = r^2","type":"equation"}]
Here's the equation we're working with.

[@4.5:highlight:{"path":[{"x":50,"y":50},{"x":250,"y":50},{"x":250,"y":200},{"x":50,"y":200}]}]
This is the key area to focus on.
```

### 2. Backend Processing

1. **Parse cues** from LLM response using `parseDrawingCuesFromText()`
2. **Generate audio** with ElevenLabs TTS
3. **Stream audio chunks** with timestamps
4. **Send explanation** with `drawingCues` array to frontend

### 3. Frontend Rendering

1. **AnimatedDrawing component** receives cues array
2. **Tracks audio playback time** via `currentTime` prop
3. **Draws strokes at exact timestamps** using Rough.js
4. **Animates with GSAP** for smooth transitions
5. **Syncs perfectly** with spoken explanation

## Component Architecture

### AnimatedDrawing.tsx

```typescript
interface DrawingCue {
  timestamp: number;  // Seconds from audio start
  type: 'stroke' | 'text' | 'diagram' | 'highlight';
  data: {
    path?: Array<{x: number, y: number}>;
    text?: string;
    position?: {x: number, y: number};
    style?: 'hand-drawn' | 'precise';
    color?: string;
    lineWidth?: number;
  };
}
```

**Features:**
- Renders cues when `currentTime >= cue.timestamp`
- Uses Rough.js for hand-drawn style
- Falls back to precise canvas drawing
- Supports multiple cue types

### Python Backend (Manim)

**Endpoint:** `POST /api/manim/generate`

**Request:**
```json
{
  "type": "diagram",
  "data": {
    "latex": "x^2 + y^2 = r^2",
    "description": "Circle equation"
  },
  "timestamp": 2.5
}
```

**Response:**
```json
{
  "success": true,
  "imageUrl": "/manim_output/diagram.png",
  "animationUrl": "/manim_output/diagram.mp4"
}
```

## Audio-Drawing Synchronization

1. **Audio chunks** include `timestamp` field
2. **Frontend tracks** `audioTime` state
3. **AnimatedDrawing** receives `currentTime` prop
4. **Cues render** when `currentTime >= cue.timestamp`
5. **Smooth animations** via GSAP for transitions

## Installation

### Frontend Dependencies

```bash
npm install roughjs gsap motion
```

### Python Backend

```bash
cd python-backend
pip install -r requirements.txt
```

## Usage Example

```typescript
// Backend sends explanation with cues
socket.emit('explanation', {
  text: "Let me draw this for you...",
  drawingCues: [
    {
      timestamp: 1.0,
      type: 'stroke',
      data: {
        path: [{x: 100, y: 100}, {x: 200, y: 150}],
        style: 'hand-drawn',
        color: '#3b82f6'
      }
    }
  ]
});

// Frontend renders
<AnimatedDrawing
  cues={drawingCues}
  containerRef={containerRef}
  isPlaying={isPlaying}
  currentTime={audioTime}
/>
```

## Benefits

1. **Perfect Sync**: Drawings appear exactly when mentioned in speech
2. **Hand-drawn Style**: Rough.js creates natural, teacher-like appearance
3. **Smooth Animations**: GSAP ensures professional transitions
4. **Scalable**: Can handle complex mathematical diagrams via Manim
5. **Flexible**: Supports multiple drawing types (stroke, text, diagram, highlight)

