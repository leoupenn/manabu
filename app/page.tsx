'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { getApiBaseUrl } from '@/lib/auth';

export default function LandingPage() {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [email, setEmail] = useState('');
  const [waitlistStatus, setWaitlistStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState('');
  const [passwordError, setPasswordError] = useState('');

  // Check if already unlocked (stored in sessionStorage)
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const unlocked = sessionStorage.getItem('landingUnlocked');
      if (unlocked === 'true') {
        setIsUnlocked(true);
      }
    }
  }, []);

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError('');

    try {
      const apiUrl = getApiBaseUrl();
      const response = await fetch(`${apiUrl}/api/landing/check-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });

      const data = await response.json();

      if (data.success) {
        setIsUnlocked(true);
        if (typeof window !== 'undefined') {
          sessionStorage.setItem('landingUnlocked', 'true');
        }
      } else {
        setPasswordError(data.error || 'Incorrect password');
      }
    } catch (error) {
      console.error('[Landing] Password check error:', error);
      setPasswordError('Failed to verify password. Please try again.');
    }
  };

  const handleWaitlistSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setWaitlistStatus('loading');
    setErrorMessage('');

    if (!email || !email.includes('@')) {
      setErrorMessage('Please enter a valid email address');
      setWaitlistStatus('error');
      return;
    }

    try {
      const apiUrl = getApiBaseUrl();
      const response = await fetch(`${apiUrl}/api/landing/waitlist`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });

      const data = await response.json();

      if (data.success) {
        setWaitlistStatus('success');
        setEmail('');
      } else {
        setErrorMessage(data.error || 'Failed to join waitlist. Please try again.');
        setWaitlistStatus('error');
      }
    } catch (error) {
      setErrorMessage('Failed to join waitlist. Please try again.');
      setWaitlistStatus('error');
    }
  };

  const handleEnterApp = () => {
    router.push('/login');
  };

  if (!isUnlocked) {
    return (
      <main className="min-h-screen bg-gradient-to-br from-blue-50 via-indigo-50 to-purple-50 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-2xl shadow-soft-lg p-8 animate-scale-in">
          <div className="text-center mb-8">
            <h1 className="text-4xl font-bold text-gray-900 mb-2">AI Supertutor</h1>
            <p className="text-gray-600">Enter password to continue</p>
          </div>
          
          <form onSubmit={handlePasswordSubmit} className="space-y-4">
            <div>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password"
                className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-gray-900"
                autoFocus
              />
              {passwordError && (
                <p className="mt-2 text-sm text-red-600">{passwordError}</p>
              )}
            </div>
            <button
              type="submit"
              className="w-full px-6 py-3 bg-blue-600 text-white rounded-xl font-semibold hover:bg-blue-700 transition-colors shadow-soft hover:shadow-soft-lg"
            >
              Unlock
            </button>
          </form>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-gradient-to-br from-blue-50 via-indigo-50 to-purple-50">
      <div className="max-w-4xl mx-auto px-4 py-16">
        {/* Header */}
        <div className="text-center mb-16 animate-slide-down">
          <h1 className="text-5xl font-bold text-gray-900 mb-4">
            AI Supertutor
          </h1>
          <p className="text-xl text-gray-600 max-w-2xl mx-auto">
            An intelligent tutoring system that listens, adapts, and teaches like a real tutor
          </p>
        </div>

        {/* Description Section */}
        <div className="bg-white rounded-2xl shadow-soft-lg p-8 mb-8 animate-slide-up">
          <h2 className="text-2xl font-semibold text-gray-900 mb-6">About AI Supertutor</h2>
          
          <div className="prose prose-lg max-w-none text-gray-700 space-y-4">
            <p>
              We are building an AI superteacher that actually teaches like a real tutor/teacher—listening to students while being able to stop, listen, and adapt its explanation to the student&apos;s questions even while in the middle of drawing figures during a solution explanation.
            </p>
            
            <p>
              The explanation will be voiced over by a natural AI voice such as ElevenLabs, able to pause and react naturally to students&apos; questions. Ultimately, we want solutions to be drawn out in a style similar to Khan Academy with the ability for students to say &quot;wait, I don&apos;t get it&quot; pausing the explanation, then the student can circle what they don&apos;t understand and the AI can adjust to better suit the student&apos;s needs.
            </p>
            
            <p>
              The student should be able to upload a picture of the problem they need help with from taking a picture using their smartphone linked by a QR code. They can also use this method to upload incomplete solution attempts and work to help the AI superteacher understand where they are stuck.
            </p>
          </div>
        </div>

        {/* Features Section */}
        <div className="bg-white rounded-2xl shadow-soft-lg p-8 mb-8 animate-slide-up">
          <h2 className="text-2xl font-semibold text-gray-900 mb-6">Key Features</h2>
          
          <div className="grid md:grid-cols-2 gap-6">
            <div className="space-y-4">
              <div className="flex items-start space-x-3">
                <svg className="w-6 h-6 text-blue-600 mt-1 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
                </svg>
                <div>
                  <h3 className="font-semibold text-gray-900 mb-1">Real-time Voice Interaction</h3>
                  <p className="text-gray-600 text-sm">Continuous listening with interruption support - ask questions anytime, even mid-explanation</p>
                </div>
              </div>
              
              <div className="flex items-start space-x-3">
                <svg className="w-6 h-6 text-blue-600 mt-1 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                </svg>
                <div>
                  <h3 className="font-semibold text-gray-900 mb-1">Hand-drawn Animations</h3>
                  <p className="text-gray-600 text-sm">Khan Academy-style drawings that appear in sync with audio explanations</p>
                </div>
              </div>
              
              <div className="flex items-start space-x-3">
                <svg className="w-6 h-6 text-blue-600 mt-1 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
                </svg>
                <div>
                  <h3 className="font-semibold text-gray-900 mb-1">Adaptive Teaching</h3>
                  <p className="text-gray-600 text-sm">AI adapts explanations based on your questions and highlighted confusion areas</p>
                </div>
              </div>
            </div>
            
            <div className="space-y-4">
              <div className="flex items-start space-x-3">
                <svg className="w-6 h-6 text-blue-600 mt-1 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
                <div>
                  <h3 className="font-semibold text-gray-900 mb-1">QR Code Upload</h3>
                  <p className="text-gray-600 text-sm">Upload problems from your smartphone using QR codes - quick and easy</p>
                </div>
              </div>
              
              <div className="flex items-start space-x-3">
                <svg className="w-6 h-6 text-blue-600 mt-1 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
                <div>
                  <h3 className="font-semibold text-gray-900 mb-1">LaTeX & Math Rendering</h3>
                  <p className="text-gray-600 text-sm">Beautiful mathematical diagrams and equations rendered with precision</p>
                </div>
              </div>
              
              <div className="flex items-start space-x-3">
                <svg className="w-6 h-6 text-blue-600 mt-1 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <div>
                  <h3 className="font-semibold text-gray-900 mb-1">History & Practice</h3>
                  <p className="text-gray-600 text-sm">Save sessions, review past problems, and generate practice problems</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Waitlist Form */}
        <div className="bg-white rounded-2xl shadow-soft-lg p-8 animate-slide-up">
          <h2 className="text-2xl font-semibold text-gray-900 mb-4">Join the Waitlist</h2>
          <p className="text-gray-600 mb-6">
            Be among the first to experience AI Supertutor when it launches.
          </p>

          {waitlistStatus === 'success' ? (
            <div className="bg-green-50 border-2 border-green-200 rounded-xl p-6 text-center">
              <svg className="w-12 h-12 text-green-600 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <h3 className="text-lg font-semibold text-green-900 mb-2">You&apos;re on the list!</h3>
              <p className="text-green-700">We&apos;ll notify you when AI Supertutor is ready.</p>
            </div>
          ) : (
            <form onSubmit={handleWaitlistSubmit} className="space-y-4">
              <div>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter your email address"
                  required
                  className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-gray-900"
                  disabled={waitlistStatus === 'loading'}
                />
                {errorMessage && (
                  <p className="mt-2 text-sm text-red-600">{errorMessage}</p>
                )}
              </div>
              <button
                type="submit"
                disabled={waitlistStatus === 'loading'}
                className="w-full px-6 py-3 bg-blue-600 text-white rounded-xl font-semibold hover:bg-blue-700 transition-colors shadow-soft hover:shadow-soft-lg disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {waitlistStatus === 'loading' ? 'Joining...' : 'Join Waitlist'}
              </button>
            </form>
          )}
        </div>

        {/* Enter App Button */}
        <div className="text-center mt-8 animate-slide-up">
          <button
            onClick={handleEnterApp}
            className="px-8 py-4 bg-green-600 text-white rounded-xl font-semibold hover:bg-green-700 transition-colors shadow-soft hover:shadow-soft-lg text-lg"
          >
            Enter Application
          </button>
        </div>
      </div>
    </main>
  );
}
