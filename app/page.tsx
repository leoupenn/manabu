'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';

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
      const response = await fetch('/api/landing/check-password', {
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
      const response = await fetch('/api/landing/waitlist', {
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
