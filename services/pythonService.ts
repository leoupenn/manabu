/**
 * Service to communicate with Python backend for Manim diagram generation
 */

import axios from 'axios';

export interface ManimRequest {
  type: 'diagram' | 'animation' | 'equation';
  data: {
    latex?: string;
    description?: string;
    elements?: Array<{
      type: string;
      position: { x: number; y: number };
      properties?: any;
    }>;
  };
  timestamp?: number;
}

export interface ManimResponse {
  success: boolean;
  imageUrl?: string;
  animationUrl?: string;
  svgPath?: string;
  error?: string;
}

class PythonService {
  private baseUrl: string;

  constructor() {
    this.baseUrl = process.env.PYTHON_SERVICE_URL || 'http://localhost:5000';
  }

  async generateDiagram(request: ManimRequest): Promise<ManimResponse> {
    try {
      const response = await axios.post(`${this.baseUrl}/api/manim/generate`, request, {
        timeout: 30000 // 30 second timeout for diagram generation
      });

      return response.data;
    } catch (error: any) {
      console.error('Python service error:', error);
      return {
        success: false,
        error: error.message || 'Failed to generate diagram'
      };
    }
  }

  async generateAnimation(request: ManimRequest): Promise<ManimResponse> {
    try {
      const response = await axios.post(`${this.baseUrl}/api/manim/animate`, request, {
        timeout: 60000 // 60 second timeout for animations
      });

      return response.data;
    } catch (error: any) {
      console.error('Python animation service error:', error);
      return {
        success: false,
        error: error.message || 'Failed to generate animation'
      };
    }
  }

  async healthCheck(): Promise<boolean> {
    try {
      const response = await axios.get(`${this.baseUrl}/api/health`, {
        timeout: 5000
      });
      return response.status === 200;
    } catch {
      return false;
    }
  }
}

export const pythonService = new PythonService();

