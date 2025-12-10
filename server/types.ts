import { RoughJSOutput } from '../services/claudeService';

export interface TutorMessage {
  type: 'explanation' | 'question' | 'interruption' | 'clarification';
  content: string;
  latex?: string | string[];
  step?: number;
  timestamp: number;
  roughJSData?: RoughJSOutput;
  diagramImageUrl?: string;  // For DALL-E generated images
}

export interface AudioChunk {
  type: 'audio';
  data: ArrayBuffer;
  timestamp: number;
}

export interface StudentAnnotation {
  type: 'annotation';
  selectedText: string;
  coordinates: { x: number; y: number; width: number; height: number };
  timestamp: number;
}

export type WebSocketMessage = TutorMessage | AudioChunk | StudentAnnotation;

export interface SessionState {
  sessionId: string;
  isListening: boolean;
  isSpeaking: boolean;
  currentExplanation?: string;
  conversationHistory: TutorMessage[];
  audioEnabled?: boolean;
}

