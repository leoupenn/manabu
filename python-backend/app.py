"""
Python backend for Manim diagram generation
Run with: python app.py or uvicorn app:app --reload
"""

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import Optional, List, Dict, Any
import subprocess
import os
import json
from pathlib import Path

app = FastAPI()

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # In production, specify exact origins
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class ManimRequest(BaseModel):
    type: str  # 'diagram', 'animation', 'equation'
    data: Dict[str, Any]
    timestamp: Optional[float] = None

class ManimResponse(BaseModel):
    success: bool
    imageUrl: Optional[str] = None
    animationUrl: Optional[str] = None
    svgPath: Optional[str] = None
    error: Optional[str] = None

@app.get("/api/health")
async def health_check():
    return {"status": "ok", "service": "manim-backend"}

@app.post("/api/manim/generate", response_model=ManimResponse)
async def generate_diagram(request: ManimRequest):
    """
    Generate a Manim diagram based on the request
    """
    try:
        # Create output directory
        output_dir = Path("manim_output")
        output_dir.mkdir(exist_ok=True)
        
        # Generate Manim scene code
        scene_code = generate_manim_code(request)
        
        # Write scene file
        scene_file = output_dir / "scene.py"
        with open(scene_file, "w") as f:
            f.write(scene_code)
        
        # Render with Manim
        result = subprocess.run(
            ["manim", "-ql", str(scene_file), "DiagramScene", "-o", "diagram"],
            cwd=output_dir,
            capture_output=True,
            text=True,
            timeout=30
        )
        
        if result.returncode != 0:
            return ManimResponse(
                success=False,
                error=f"Manim rendering failed: {result.stderr}"
            )
        
        # Find output file
        output_file = output_dir / "videos" / "DiagramScene" / "480p15" / "diagram.mp4"
        if not output_file.exists():
            # Try PNG instead
            output_file = output_dir / "images" / "DiagramScene" / "diagram.png"
        
        if output_file.exists():
            # In production, upload to storage and return URL
            # For now, return relative path
            return ManimResponse(
                success=True,
                imageUrl=f"/manim_output/{output_file.relative_to(output_dir)}",
                animationUrl=f"/manim_output/{output_file.relative_to(output_dir)}" if output_file.suffix == ".mp4" else None
            )
        else:
            return ManimResponse(
                success=False,
                error="Output file not found"
            )
            
    except subprocess.TimeoutExpired:
        return ManimResponse(
            success=False,
            error="Manim rendering timed out"
        )
    except Exception as e:
        return ManimResponse(
            success=False,
            error=str(e)
        )

def generate_manim_code(request: ManimRequest) -> str:
    """
    Generate Manim scene code based on request
    """
    if request.type == "equation" and request.data.get("latex"):
        latex = request.data["latex"]
        return f"""
from manim import *

class DiagramScene(Scene):
    def construct(self):
        equation = MathTex(r"{latex}")
        self.play(Write(equation))
        self.wait()
"""
    elif request.type == "diagram":
        # Generate diagram based on description
        description = request.data.get("description", "")
        return f"""
from manim import *

class DiagramScene(Scene):
    def construct(self):
        # Auto-generated diagram based on: {description}
        text = Text("{description}")
        self.play(Write(text))
        self.wait()
"""
    else:
        return """
from manim import *

class DiagramScene(Scene):
    def construct(self):
        text = Text("Diagram")
        self.play(Write(text))
        self.wait()
"""

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=5000)

