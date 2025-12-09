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
    <main className="min-h-screen bg-white">
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-br from-blue-600 via-indigo-600 to-purple-600 text-white">
        <div className="absolute inset-0 bg-grid-pattern opacity-10"></div>
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-24 sm:py-32">
          <div className="text-center">
            <h1 className="text-5xl sm:text-6xl lg:text-7xl font-bold mb-6 tracking-tight">
              AI Supertutor
            </h1>
            <p className="text-xl sm:text-2xl text-blue-100 max-w-3xl mx-auto mb-8 leading-relaxed">
              The intelligent tutoring system that listens, adapts, and teaches like a real tutor
            </p>
            <p className="text-lg text-blue-200 max-w-2xl mx-auto">
              Coming soon. Join the waitlist to be among the first to experience the future of personalized learning.
            </p>
          </div>
        </div>
      </section>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24">
        {/* What We're Building */}
        <section className="mb-20">
          <div className="text-center mb-12">
            <h2 className="text-4xl font-bold text-gray-900 mb-4">What We&apos;re Building</h2>
            <p className="text-xl text-gray-600 max-w-3xl mx-auto">
              An AI superteacher that actually teaches like a real tutor—listening, adapting, and responding to your needs in real-time.
            </p>
          </div>

          <div className="grid md:grid-cols-2 gap-8 lg:gap-12">
            <div className="bg-gradient-to-br from-blue-50 to-indigo-50 rounded-2xl p-8 border border-blue-100">
              <div className="flex items-center mb-4">
                <div className="w-12 h-12 bg-blue-600 rounded-xl flex items-center justify-center mr-4">
                  <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
                  </svg>
                </div>
                <h3 className="text-2xl font-bold text-gray-900">Interactive Voice Learning</h3>
              </div>
              <p className="text-gray-700 leading-relaxed">
                Ask questions anytime—even mid-explanation. Our AI tutor listens continuously and can pause, adapt, and clarify concepts on the fly. Powered by natural AI voices that sound human, making learning feel like a real conversation with a teacher.
              </p>
            </div>

            <div className="bg-gradient-to-br from-purple-50 to-pink-50 rounded-2xl p-8 border border-purple-100">
              <div className="flex items-center mb-4">
                <div className="w-12 h-12 bg-purple-600 rounded-xl flex items-center justify-center mr-4">
                  <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                  </svg>
                </div>
                <h3 className="text-2xl font-bold text-gray-900">Hand-drawn Visual Explanations</h3>
              </div>
              <p className="text-gray-700 leading-relaxed">
                Watch solutions come to life with Khan Academy-style hand-drawn animations. Every stroke appears in perfect sync with the audio explanation, making complex concepts easy to follow and understand.
              </p>
            </div>

            <div className="bg-gradient-to-br from-green-50 to-emerald-50 rounded-2xl p-8 border border-green-100">
              <div className="flex items-center mb-4">
                <div className="w-12 h-12 bg-green-600 rounded-xl flex items-center justify-center mr-4">
                  <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
                  </svg>
                </div>
                <h3 className="text-2xl font-bold text-gray-900">Adaptive Teaching</h3>
              </div>
              <p className="text-gray-700 leading-relaxed">
                Say &quot;wait, I don&apos;t get it&quot; and the AI pauses. Circle what confuses you, and the tutor adjusts its explanation to address your specific needs. It learns from your questions and adapts its teaching style in real-time.
              </p>
            </div>

            <div className="bg-gradient-to-br from-orange-50 to-amber-50 rounded-2xl p-8 border border-orange-100">
              <div className="flex items-center mb-4">
                <div className="w-12 h-12 bg-orange-600 rounded-xl flex items-center justify-center mr-4">
                  <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                  </svg>
                </div>
                <h3 className="text-2xl font-bold text-gray-900">Easy Problem Upload</h3>
              </div>
              <p className="text-gray-700 leading-relaxed">
                Snap a photo of any problem with your smartphone using our QR code system. Upload incomplete work to help the AI understand where you&apos;re stuck. It&apos;s that simple.
              </p>
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section className="mb-20">
          <div className="text-center mb-12">
            <h2 className="text-4xl font-bold text-gray-900 mb-4">How It Works</h2>
            <p className="text-xl text-gray-600 max-w-3xl mx-auto">
              A seamless learning experience designed to feel natural and intuitive
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-8">
            <div className="text-center">
              <div className="w-16 h-16 bg-blue-600 rounded-full flex items-center justify-center mx-auto mb-4 text-white text-2xl font-bold">
                1
              </div>
              <h3 className="text-xl font-semibold text-gray-900 mb-2">Upload Your Problem</h3>
              <p className="text-gray-600">
                Take a photo or upload an image of the problem you need help with. Use QR codes for quick mobile uploads.
              </p>
            </div>

            <div className="text-center">
              <div className="w-16 h-16 bg-purple-600 rounded-full flex items-center justify-center mx-auto mb-4 text-white text-2xl font-bold">
                2
              </div>
              <h3 className="text-xl font-semibold text-gray-900 mb-2">Get Interactive Explanation</h3>
              <p className="text-gray-600">
                Watch as the AI tutor explains step-by-step with synchronized drawings and natural voice narration.
              </p>
            </div>

            <div className="text-center">
              <div className="w-16 h-16 bg-green-600 rounded-full flex items-center justify-center mx-auto mb-4 text-white text-2xl font-bold">
                3
              </div>
              <h3 className="text-xl font-semibold text-gray-900 mb-2">Ask Questions Anytime</h3>
              <p className="text-gray-600">
                Interrupt, ask questions, or highlight confusing parts. The AI adapts and clarifies in real-time.
              </p>
            </div>
          </div>
        </section>

        {/* Key Features Grid */}
        <section className="mb-20">
          <div className="text-center mb-12">
            <h2 className="text-4xl font-bold text-gray-900 mb-4">Key Features</h2>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            <div className="p-6 bg-gray-50 rounded-xl border border-gray-200">
              <h4 className="font-semibold text-gray-900 mb-2">Real-time Voice Interaction</h4>
              <p className="text-sm text-gray-600">Continuous listening with interruption support</p>
            </div>
            <div className="p-6 bg-gray-50 rounded-xl border border-gray-200">
              <h4 className="font-semibold text-gray-900 mb-2">Timestamped Animations</h4>
              <p className="text-sm text-gray-600">Rough.js + GSAP for hand-drawn style graphics</p>
            </div>
            <div className="p-6 bg-gray-50 rounded-xl border border-gray-200">
              <h4 className="font-semibold text-gray-900 mb-2">LaTeX Rendering</h4>
              <p className="text-sm text-gray-600">Clean, precise mathematical diagrams</p>
            </div>
            <div className="p-6 bg-gray-50 rounded-xl border border-gray-200">
              <h4 className="font-semibold text-gray-900 mb-2">QR Code Upload</h4>
              <p className="text-sm text-gray-600">Quick problem upload from smartphone</p>
            </div>
            <div className="p-6 bg-gray-50 rounded-xl border border-gray-200">
              <h4 className="font-semibold text-gray-900 mb-2">Interactive Explanations</h4>
              <p className="text-sm text-gray-600">Freeform drawing to highlight confusion</p>
            </div>
            <div className="p-6 bg-gray-50 rounded-xl border border-gray-200">
              <h4 className="font-semibold text-gray-900 mb-2">History & Practice</h4>
              <p className="text-sm text-gray-600">Save sessions and generate practice problems</p>
            </div>
          </div>
        </section>

        {/* Waitlist Section */}
        <section className="max-w-2xl mx-auto">
          <div className="bg-gradient-to-br from-blue-600 to-indigo-600 rounded-3xl p-8 sm:p-12 text-white text-center shadow-2xl">
            <h2 className="text-3xl sm:text-4xl font-bold mb-4">Join the Waitlist</h2>
            <p className="text-lg text-blue-100 mb-8 max-w-xl mx-auto">
              Be among the first to experience AI Supertutor when it launches. Get early access and help shape the future of personalized learning.
            </p>

            {waitlistStatus === 'success' ? (
              <div className="bg-white/20 backdrop-blur-sm rounded-2xl p-8 border border-white/30">
                <svg className="w-16 h-16 text-white mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <h3 className="text-2xl font-semibold mb-2">You&apos;re on the list!</h3>
                <p className="text-blue-100">We&apos;ll notify you when AI Supertutor is ready.</p>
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
                    className="w-full px-6 py-4 bg-white text-gray-900 rounded-xl focus:outline-none focus:ring-4 focus:ring-white/50 border-0 text-lg placeholder-gray-500"
                    disabled={waitlistStatus === 'loading'}
                  />
                  {errorMessage && (
                    <p className="mt-2 text-sm text-red-200">{errorMessage}</p>
                  )}
                </div>
                <button
                  type="submit"
                  disabled={waitlistStatus === 'loading'}
                  className="w-full px-8 py-4 bg-white text-blue-600 rounded-xl font-semibold hover:bg-blue-50 transition-colors shadow-lg hover:shadow-xl disabled:opacity-50 disabled:cursor-not-allowed text-lg"
                >
                  {waitlistStatus === 'loading' ? 'Joining...' : 'Join Waitlist'}
                </button>
              </form>
            )}
          </div>
        </section>
      </div>

      {/* Footer */}
      <footer className="bg-gray-50 border-t border-gray-200 py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row justify-between items-center text-sm text-gray-600">
            <div className="mb-4 sm:mb-0">
              <p>&copy; {new Date().getFullYear()} AI Supertutor. All rights reserved.</p>
            </div>
            <div className="flex items-center space-x-6">
              <button
                onClick={handleEnterApp}
                className="text-gray-600 hover:text-gray-900 transition-colors underline decoration-2 underline-offset-4"
              >
                Access Application
              </button>
            </div>
          </div>
        </div>
      </footer>
    </main>
  );
}
