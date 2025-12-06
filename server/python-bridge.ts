/**
 * Bridge service to communicate with Python/Manim backend
 */

import axios from 'axios';

export interface DrawingCue {
  timestamp: number;
  type: 'stroke' | 'text' | 'diagram' | 'highlight';
  data: any;
}

export interface ManimRequest {
  type: 'diagram' | 'animation' | 'equation';
  data: {
    latex?: string;
    description?: string;
    elements?: any[];
  };
  timestamp?: number;
}

class PythonBridge {
  private baseUrl: string;

  constructor() {
    this.baseUrl = process.env.PYTHON_SERVICE_URL || 'http://localhost:5000';
  }

  async generateDiagram(request: ManimRequest): Promise<{ success: boolean; imageUrl?: string; error?: string }> {
    try {
      const response = await axios.post(`${this.baseUrl}/api/manim/generate`, request, {
        timeout: 30000
      });
      return response.data;
    } catch (error: any) {
      console.error('Python bridge error:', error);
      return {
        success: false,
        error: error.message || 'Failed to generate diagram'
      };
    }
  }

  async healthCheck(): Promise<boolean> {
    try {
      const response = await axios.get(`${this.baseUrl}/api/health`, { timeout: 5000 });
      return response.status === 200;
    } catch {
      return false;
    }
  }
}

export const pythonBridge = new PythonBridge();

