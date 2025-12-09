'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { getApiBaseUrl } from '@/lib/auth';

export default function LandingPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [waitlistStatus, setWaitlistStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState('');

  // Force hide any header elements on landing page
  useEffect(() => {
    // Hide all header elements
    const headers = document.querySelectorAll('header');
    headers.forEach(header => {
      (header as HTMLElement).style.display = 'none';
    });

    // Also ensure body/html have no top spacing
    document.body.style.marginTop = '0';
    document.body.style.paddingTop = '0';
    document.documentElement.style.marginTop = '0';
    document.documentElement.style.paddingTop = '0';

    // Cleanup function to restore headers when leaving page
    return () => {
      headers.forEach(header => {
        (header as HTMLElement).style.display = '';
      });
    };
  }, []);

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

    return (
    <main className="min-h-screen bg-white" style={{ marginTop: 0, paddingTop: 0 }}>
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-br from-slate-50 via-emerald-50/30 to-teal-50/40">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_50%,rgba(107,142,127,0.05),transparent)]"></div>
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 sm:py-28 lg:py-32">
          <div className="text-center">
            {/* Logo */}
            <div className="mb-8 flex justify-center">
              <img
                src="/images/mugen-logo.png"
                alt="MUGEN"
                className="h-20 sm:h-24 lg:h-28 w-auto"
                onError={(e) => {
                  const target = e.target as HTMLImageElement;
                  target.style.display = 'none';
                  const placeholder = target.nextElementSibling as HTMLElement;
                  if (placeholder) placeholder.style.display = 'flex';
                }}
              />
              <div className="hidden items-center justify-center" style={{ display: 'none' }}>
                <div className="text-center">
                  <div className="text-4xl sm:text-5xl font-bold text-[#6B8E7F] mb-2">MUGEN</div>
                  <div className="text-2xl sm:text-3xl text-[#6B8E7F]">無限</div>
                </div>
              </div>
            </div>
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold mb-6 tracking-tight text-gray-900">
              AI Supertutor
            </h1>
            <p className="text-xl sm:text-2xl text-gray-700 max-w-3xl mx-auto mb-8 leading-relaxed font-light">
              The intelligent tutoring system that listens, adapts, and teaches like a real tutor
            </p>
            <p className="text-lg text-gray-600 max-w-2xl mx-auto">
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
            <div className="bg-gradient-to-br from-emerald-50/50 to-teal-50/50 rounded-3xl overflow-hidden border border-emerald-100/50 shadow-sm hover:shadow-lg transition-all duration-300">
              <div className="aspect-video bg-gradient-to-br from-emerald-100/30 to-teal-100/30 relative">
                <img
                  src="/images/voice-learning.jpg"
                  alt="Interactive Voice Learning"
                  className="w-full h-full object-cover"
                  onError={(e) => {
                    const target = e.target as HTMLImageElement;
                    target.style.display = 'none';
                  }}
                />
              </div>
              <div className="p-8">
                <div className="flex items-center mb-4">
                  <div className="w-12 h-12 bg-[#6B8E7F] rounded-2xl flex items-center justify-center mr-4 shadow-sm">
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
            </div>

            <div className="bg-gradient-to-br from-slate-50 to-emerald-50/30 rounded-3xl overflow-hidden border border-slate-200/50 shadow-sm hover:shadow-lg transition-all duration-300">
              <div className="aspect-video bg-gradient-to-br from-slate-100/30 to-emerald-100/30 relative">
                <img
                  src="/images/hand-drawn-explanations.jpg"
                  alt="Hand-drawn Visual Explanations"
                  className="w-full h-full object-cover"
                  onError={(e) => {
                    const target = e.target as HTMLImageElement;
                    target.style.display = 'none';
                  }}
                />
              </div>
              <div className="p-8">
                <div className="flex items-center mb-4">
                  <div className="w-12 h-12 bg-[#5A7A6B] rounded-2xl flex items-center justify-center mr-4 shadow-sm">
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
            </div>

            <div className="bg-gradient-to-br from-teal-50/50 to-emerald-50/50 rounded-3xl overflow-hidden border border-teal-100/50 shadow-sm hover:shadow-lg transition-all duration-300">
              <div className="aspect-video bg-gradient-to-br from-teal-100/30 to-emerald-100/30 relative">
                <img
                  src="/images/adaptive-teaching.jpg"
                  alt="Adaptive Teaching"
                  className="w-full h-full object-cover"
                  onError={(e) => {
                    const target = e.target as HTMLImageElement;
                    target.style.display = 'none';
                  }}
                />
              </div>
              <div className="p-8">
                <div className="flex items-center mb-4">
                  <div className="w-12 h-12 bg-[#6B8E7F] rounded-2xl flex items-center justify-center mr-4 shadow-sm">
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
            </div>

            <div className="bg-gradient-to-br from-slate-50 to-teal-50/30 rounded-3xl overflow-hidden border border-slate-200/50 shadow-sm hover:shadow-lg transition-all duration-300">
              <div className="aspect-video bg-gradient-to-br from-slate-100/30 to-teal-100/30 relative">
                <img
                  src="/images/qr-upload.jpg"
                  alt="Easy Problem Upload"
                  className="w-full h-full object-cover"
                  onError={(e) => {
                    const target = e.target as HTMLImageElement;
                    target.style.display = 'none';
                  }}
                />
              </div>
              <div className="p-8">
                <div className="flex items-center mb-4">
                  <div className="w-12 h-12 bg-[#5A7A6B] rounded-2xl flex items-center justify-center mr-4 shadow-sm">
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
        </div>
        </section>

        {/* See It In Action - Video Showcase */}
        <section className="mb-20">
          <div className="text-center mb-12">
            <h2 className="text-4xl font-bold text-gray-900 mb-4">See It In Action</h2>
            <p className="text-xl text-gray-600 max-w-3xl mx-auto">
              Watch how AI Supertutor transforms learning with interactive explanations
          </p>
        </div>

          <div className="grid md:grid-cols-2 gap-8 lg:gap-12">
            {/* Video: Hand-drawn Explanations */}
            <div className="bg-gray-900 rounded-3xl overflow-hidden shadow-2xl">
              <div className="aspect-video bg-gradient-to-br from-[#5A7A6B] to-[#4A6B5F] flex items-center justify-center relative">
                <video
                  className="w-full h-full object-cover"
                  controls
                  poster="/images/hand-drawn-poster.jpg"
                  preload="metadata"
                >
                  <source src="/videos/hand-drawn-explanations.mp4" type="video/mp4" />
                  <source src="/videos/hand-drawn-explanations.webm" type="video/webm" />
                  Your browser does not support the video tag.
                </video>
                {/* Placeholder if video doesn't exist */}
                <div className="absolute inset-0 flex items-center justify-center text-white">
                  <div className="text-center">
                    <svg className="w-16 h-16 mx-auto mb-4 opacity-50" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                    </svg>
                    <p className="text-sm opacity-75">Video: Hand-drawn Explanations</p>
                  </div>
                </div>
              </div>
              <div className="p-6 bg-gray-800 text-white">
                <h3 className="text-xl font-bold mb-2">Hand-drawn Visual Explanations</h3>
                <p className="text-gray-300 text-sm">
                  Watch as complex math problems are solved step-by-step with synchronized hand-drawn animations that appear in real-time with the audio explanation.
                </p>
              </div>
            </div>

            {/* Video: Voice Interaction */}
            <div className="bg-gray-900 rounded-3xl overflow-hidden shadow-2xl">
              <div className="aspect-video bg-gradient-to-br from-[#6B8E7F] to-[#5A7A6B] flex items-center justify-center relative">
                <video
                  className="w-full h-full object-cover"
                  controls
                  poster="/images/voice-interaction-poster.jpg"
                  preload="metadata"
                >
                  <source src="/videos/voice-interaction.mp4" type="video/mp4" />
                  <source src="/videos/voice-interaction.webm" type="video/webm" />
                  Your browser does not support the video tag.
                </video>
                {/* Placeholder if video doesn't exist */}
                <div className="absolute inset-0 flex items-center justify-center text-white">
                  <div className="text-center">
                    <svg className="w-16 h-16 mx-auto mb-4 opacity-50" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
                    </svg>
                    <p className="text-sm opacity-75">Video: Voice Interaction</p>
                  </div>
                </div>
              </div>
              <div className="p-6 bg-gray-800 text-white">
                <h3 className="text-xl font-bold mb-2">Interactive Voice Learning</h3>
                <p className="text-gray-300 text-sm">
                  See how you can interrupt the AI mid-explanation, ask questions, and get instant clarifications. The tutor adapts in real-time to your needs.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Feature Showcase Gallery */}
        <section className="mb-20">
          <div className="text-center mb-12">
            <h2 className="text-4xl font-bold text-gray-900 mb-4">Key Features Showcase</h2>
            <p className="text-xl text-gray-600 max-w-3xl mx-auto">
              Explore the powerful features that make learning intuitive and effective
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            {/* QR Code Upload */}
            <div className="bg-white rounded-2xl overflow-hidden shadow-lg border border-gray-200 hover:shadow-xl transition-all duration-300 hover:scale-[1.02]">
              <div className="aspect-video bg-gradient-to-br from-emerald-100/30 to-teal-100/30 flex items-center justify-center">
                <img
                  src="/images/qr-code-upload.jpg"
                  alt="QR Code Upload Feature"
                  className="w-full h-full object-cover"
                  onError={(e) => {
                    const target = e.target as HTMLImageElement;
                    target.style.display = 'none';
                    const placeholder = target.nextElementSibling as HTMLElement;
                    if (placeholder) placeholder.style.display = 'flex';
                  }}
                />
                <div className="absolute inset-0 flex items-center justify-center text-gray-400" style={{ display: 'none' }}>
                  <div className="text-center">
                    <svg className="w-12 h-12 mx-auto mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v1m6 11h2m-6 0h-2v4m0-11v3m0 0h.01M12 12h4.01M16 20h4M4 12h4m12 0h.01M5 8h2a1 1 0 001-1V5a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1zm12 0h2a1 1 0 001-1V5a1 1 0 00-1-1h-2a1 1 0 00-1 1v2a1 1 0 001 1zM5 20h2a1 1 0 001-1v-2a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1z" />
                    </svg>
                    <p className="text-xs">QR Code Upload</p>
                  </div>
                </div>
              </div>
              <div className="p-4">
                <h3 className="font-semibold text-gray-900 mb-1">QR Code Upload</h3>
                <p className="text-sm text-gray-600">Quick problem upload from your smartphone</p>
              </div>
            </div>

            {/* Real-time Explanation */}
            <div className="bg-white rounded-2xl overflow-hidden shadow-lg border border-gray-200 hover:shadow-xl transition-all duration-300 hover:scale-[1.02]">
              <div className="aspect-video bg-gradient-to-br from-slate-100/30 to-emerald-100/30 flex items-center justify-center">
                <img
                  src="/images/real-time-explanation.jpg"
                  alt="Real-time Explanation Interface"
                  className="w-full h-full object-cover"
                  onError={(e) => {
                    const target = e.target as HTMLImageElement;
                    target.style.display = 'none';
                    const placeholder = target.nextElementSibling as HTMLElement;
                    if (placeholder) placeholder.style.display = 'flex';
                  }}
                />
                <div className="absolute inset-0 flex items-center justify-center text-gray-400" style={{ display: 'none' }}>
                  <div className="text-center">
                    <svg className="w-12 h-12 mx-auto mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                    </svg>
                    <p className="text-xs">Real-time Explanation</p>
                  </div>
                </div>
              </div>
              <div className="p-4">
                <h3 className="font-semibold text-gray-900 mb-1">Real-time Explanations</h3>
                <p className="text-sm text-gray-600">Get instant, step-by-step solutions</p>
              </div>
            </div>

            {/* Adaptive Teaching */}
            <div className="bg-white rounded-2xl overflow-hidden shadow-lg border border-gray-200 hover:shadow-xl transition-all duration-300 hover:scale-[1.02]">
              <div className="aspect-video bg-gradient-to-br from-teal-100/30 to-emerald-100/30 flex items-center justify-center">
                <img
                  src="/images/adaptive-teaching.jpg"
                  alt="Adaptive Teaching Feature"
                  className="w-full h-full object-cover"
                  onError={(e) => {
                    const target = e.target as HTMLImageElement;
                    target.style.display = 'none';
                    const placeholder = target.nextElementSibling as HTMLElement;
                    if (placeholder) placeholder.style.display = 'flex';
                  }}
                />
                <div className="absolute inset-0 flex items-center justify-center text-gray-400" style={{ display: 'none' }}>
                  <div className="text-center">
                    <svg className="w-12 h-12 mx-auto mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
                    </svg>
                    <p className="text-xs">Adaptive Teaching</p>
                  </div>
                </div>
              </div>
              <div className="p-4">
                <h3 className="font-semibold text-gray-900 mb-1">Adaptive Teaching</h3>
                <p className="text-sm text-gray-600">AI adjusts to your learning style</p>
              </div>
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
            <div className="text-center group">
              <div className="w-16 h-16 bg-[#6B8E7F] rounded-2xl flex items-center justify-center mx-auto mb-4 text-white text-2xl font-bold shadow-md group-hover:scale-110 transition-transform duration-300">
                1
              </div>
              <h3 className="text-xl font-semibold text-gray-900 mb-2">Upload Your Problem</h3>
              <p className="text-gray-600">
                Take a photo or upload an image of the problem you need help with. Use QR codes for quick mobile uploads.
              </p>
            </div>

            <div className="text-center group">
              <div className="w-16 h-16 bg-[#5A7A6B] rounded-2xl flex items-center justify-center mx-auto mb-4 text-white text-2xl font-bold shadow-md group-hover:scale-110 transition-transform duration-300">
                2
              </div>
              <h3 className="text-xl font-semibold text-gray-900 mb-2">Get Interactive Explanation</h3>
              <p className="text-gray-600">
                Watch as the AI tutor explains step-by-step with synchronized drawings and natural voice narration.
              </p>
            </div>

            <div className="text-center group">
              <div className="w-16 h-16 bg-[#6B8E7F] rounded-2xl flex items-center justify-center mx-auto mb-4 text-white text-2xl font-bold shadow-md group-hover:scale-110 transition-transform duration-300">
                3
              </div>
              <h3 className="text-xl font-semibold text-gray-900 mb-2">Ask Questions Anytime</h3>
              <p className="text-gray-600">
                Interrupt, ask questions, or highlight confusing parts. The AI adapts and clarifies in real-time.
              </p>
            </div>
          </div>
        </section>

        {/* Interface Showcase */}
        <section className="mb-20">
          <div className="text-center mb-12">
            <h2 className="text-4xl font-bold text-gray-900 mb-4">Beautiful, Intuitive Interface</h2>
            <p className="text-xl text-gray-600 max-w-3xl mx-auto">
              Experience a clean, modern interface designed for focused learning
            </p>
          </div>

          <div className="bg-gradient-to-br from-slate-50 to-emerald-50/30 rounded-3xl p-8 lg:p-12 shadow-2xl">
            <div className="bg-white rounded-2xl overflow-hidden shadow-xl">
              <div className="aspect-video bg-gradient-to-br from-emerald-50/50 to-teal-50/50 flex items-center justify-center relative">
                <img
                  src="/images/interface-screenshot.jpg"
                  alt="AI Supertutor Interface"
                  className="w-full h-full object-contain"
                  onError={(e) => {
                    const target = e.target as HTMLImageElement;
                    target.style.display = 'none';
                    const placeholder = target.nextElementSibling as HTMLElement;
                    if (placeholder) placeholder.style.display = 'flex';
                  }}
                />
                <div className="absolute inset-0 flex items-center justify-center text-gray-400" style={{ display: 'none' }}>
                  <div className="text-center">
                    <svg className="w-20 h-20 mx-auto mb-4 opacity-50" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                    </svg>
                    <p className="text-sm opacity-75">Interface Screenshot</p>
                  </div>
                </div>
              </div>
            </div>
            <div className="mt-8 grid md:grid-cols-3 gap-6">
              <div className="text-center">
                <div className="w-12 h-12 bg-[#6B8E7F] rounded-2xl flex items-center justify-center mx-auto mb-3 shadow-sm">
                  <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4" />
                  </svg>
                </div>
                <h3 className="font-semibold text-gray-900 mb-1">Customizable</h3>
                <p className="text-sm text-gray-600">Adjust playback speed and preferences</p>
              </div>
              <div className="text-center">
                <div className="w-12 h-12 bg-[#5A7A6B] rounded-2xl flex items-center justify-center mx-auto mb-3 shadow-sm">
                  <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                  </svg>
                </div>
                <h3 className="font-semibold text-gray-900 mb-1">Organized</h3>
                <p className="text-sm text-gray-600">Session history and practice problems</p>
              </div>
              <div className="text-center">
                <div className="w-12 h-12 bg-[#6B8E7F] rounded-2xl flex items-center justify-center mx-auto mb-3 shadow-sm">
                  <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                  </svg>
                </div>
                <h3 className="font-semibold text-gray-900 mb-1">Fast</h3>
                <p className="text-sm text-gray-600">Real-time responses and explanations</p>
              </div>
            </div>
          </div>
        </section>

        {/* Video Demo Section */}
        <section className="mb-20 bg-gradient-to-br from-[#6B8E7F] to-[#5A7A6B] rounded-3xl p-8 lg:p-12 text-white shadow-2xl">
          <div className="max-w-4xl mx-auto">
            <div className="text-center mb-8">
              <h2 className="text-4xl font-bold mb-4">Watch a Complete Demo</h2>
              <p className="text-xl text-white/90">
                See how AI Supertutor helps solve a real math problem from start to finish
              </p>
            </div>
            <div className="bg-gray-900 rounded-2xl overflow-hidden shadow-2xl">
              <div className="aspect-video bg-gradient-to-br from-gray-800 to-gray-900 flex items-center justify-center relative">
                <video
                  className="w-full h-full object-cover"
                  controls
                  poster="/images/full-demo-poster.jpg"
                  preload="metadata"
                >
                  <source src="/videos/full-demo.mp4" type="video/mp4" />
                  <source src="/videos/full-demo.webm" type="video/webm" />
                  Your browser does not support the video tag.
                </video>
                {/* Placeholder if video doesn't exist */}
                <div className="absolute inset-0 flex items-center justify-center">
                  <div className="text-center">
                    <svg className="w-20 h-20 mx-auto mb-4 opacity-50" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    <p className="text-sm opacity-75">Full Demo Video</p>
                    <p className="text-xs opacity-50 mt-2">Upload your demo video to /public/videos/full-demo.mp4</p>
                  </div>
                </div>
              </div>
            </div>
            <div className="mt-6 text-center">
              <p className="text-white/80 text-sm">
                This demo shows the complete workflow: uploading a problem, receiving an interactive explanation with hand-drawn animations, asking questions, and getting clarifications.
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
          <div className="bg-gradient-to-br from-[#6B8E7F] to-[#5A7A6B] rounded-3xl p-8 sm:p-12 text-white text-center shadow-2xl">
            <h2 className="text-3xl sm:text-4xl font-bold mb-4">Join the Waitlist</h2>
            <p className="text-lg text-white/90 mb-8 max-w-xl mx-auto">
              Be among the first to experience AI Supertutor when it launches. Get early access and help shape the future of personalized learning.
          </p>

          {waitlistStatus === 'success' ? (
              <div className="bg-white/20 backdrop-blur-sm rounded-2xl p-8 border border-white/30">
                <svg className="w-16 h-16 text-white mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
                <h3 className="text-2xl font-semibold mb-2">You&apos;re on the list!</h3>
                <p className="text-white/90">We&apos;ll notify you when AI Supertutor is ready.</p>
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
                  className="w-full px-8 py-4 bg-white text-[#6B8E7F] rounded-xl font-semibold hover:bg-white/90 transition-colors shadow-lg hover:shadow-xl disabled:opacity-50 disabled:cursor-not-allowed text-lg"
              >
                {waitlistStatus === 'loading' ? 'Joining...' : 'Join Waitlist'}
              </button>
            </form>
          )}
          </div>
        </section>
        </div>

      {/* Footer */}
      <footer className="bg-gradient-to-br from-slate-50 to-emerald-50/20 border-t border-gray-200 py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row justify-between items-center gap-6">
            <div className="flex items-center gap-3">
              <img
                src="/images/mugen-logo.png"
                alt="MUGEN"
                className="h-8 w-auto"
                onError={(e) => {
                  const target = e.target as HTMLImageElement;
                  target.style.display = 'none';
                  const placeholder = target.nextElementSibling as HTMLElement;
                  if (placeholder) placeholder.style.display = 'block';
                }}
              />
              <span className="hidden text-sm font-semibold text-[#6B8E7F]" style={{ display: 'none' }}>MUGEN</span>
              <p className="text-sm text-gray-600">&copy; {new Date().getFullYear()} All rights reserved.</p>
            </div>
            <div className="flex items-center space-x-6">
          <button
            onClick={handleEnterApp}
                className="text-[#6B8E7F] hover:text-[#5A7A6B] transition-colors font-medium underline decoration-2 underline-offset-4"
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
