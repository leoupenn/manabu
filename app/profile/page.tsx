'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { getCurrentUser, logout, User } from '@/lib/auth';
import { getUserPreferences, updateUserPreferences, UserPreferences } from '@/lib/preferences';
import Link from 'next/link';

export default function ProfilePage() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [preferences, setPreferences] = useState<UserPreferences>({ audioEnabled: true });
  const [saving, setSaving] = useState(false);
  const router = useRouter();

  useEffect(() => {
    getCurrentUser().then((currentUser) => {
      if (!currentUser) {
        router.push('/login');
      } else {
        setUser(currentUser);
        // Load preferences
        getUserPreferences().then((prefs) => {
          setPreferences(prefs);
          setLoading(false);
        });
      }
    });
  }, [router]);

  const handleToggleAudio = async () => {
    const newPreferences = { ...preferences, audioEnabled: !preferences.audioEnabled };
    setSaving(true);
    const success = await updateUserPreferences(newPreferences);
    if (success) {
      setPreferences(newPreferences);
      // Dispatch event to notify other components
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('preferences-updated', { detail: newPreferences }));
      }
    }
    setSaving(false);
  };

  const handleLogout = () => {
    logout();
    router.push('/login');
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 p-8">
        <div className="max-w-4xl mx-auto">
          <div className="text-center">Loading...</div>
        </div>
      </div>
    );
  }

  if (!user) {
    return null;
  }

  return (
    <div className="min-h-screen bg-gray-50 p-8">
      <div className="max-w-4xl mx-auto">
        <div className="bg-white rounded-lg shadow-lg p-8">
          <h1 className="text-3xl font-bold text-gray-900 mb-6">User Profile</h1>
          
          <div className="space-y-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Email
              </label>
              <div className="text-gray-900 text-lg">{user.email}</div>
            </div>

            {user.name && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Name
                </label>
                <div className="text-gray-900 text-lg">{user.name}</div>
              </div>
            )}

            <div className="pt-6 border-t border-gray-200">
              <h2 className="text-xl font-semibold text-gray-900 mb-4">Preferences</h2>
              
              <div className="flex items-center justify-between py-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Audio/Voice
                  </label>
                  <p className="text-sm text-gray-500">
                    Enable or disable text-to-speech audio for explanations
                  </p>
                </div>
                <button
                  onClick={handleToggleAudio}
                  disabled={saving}
                  className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 ${
                    preferences.audioEnabled ? 'bg-blue-600' : 'bg-gray-200'
                  } ${saving ? 'opacity-50 cursor-not-allowed' : ''}`}
                  role="switch"
                  aria-checked={preferences.audioEnabled}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                      preferences.audioEnabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>

            <div className="pt-6 border-t border-gray-200">
              <div className="flex gap-4">
                <Link
                  href="/history"
                  className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
                >
                  View History
                </Link>
                <Link
                  href="/explain"
                  className="px-4 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300"
                >
                  New Session
                </Link>
                <button
                  onClick={handleLogout}
                  className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700"
                >
                  Logout
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

