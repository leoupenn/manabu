'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { getCurrentUser, User } from '@/lib/auth';
import {
  listHistorySessions,
  getHistorySession,
  deleteHistorySession,
  moveHistorySession,
  HistorySession,
  listHistoryFolders,
  createHistoryFolder,
  updateHistoryFolder,
  deleteHistoryFolder,
  getHistoryFolder,
  HistoryFolder,
  getApiBaseUrl,
  generatePracticeProblems,
  PracticeProblem,
} from '@/lib/history';
import PracticeProblemModal from '@/components/PracticeProblemModal';
import Link from 'next/link';
import Image from 'next/image';
import TextWithLaTeX from '@/components/TextWithLaTeX';
import RoughJSRenderer from '@/components/RoughJSRenderer';

type ViewMode = 'details' | 'icons';

// Helper function to convert relative upload paths to full URLs
function getImageUrl(imagePath: string): string {
  if (!imagePath) return imagePath;
  
  // If already a full URL, return as is
  if (imagePath.startsWith('http://') || imagePath.startsWith('https://')) {
    return imagePath;
  }
  
  // If it's a relative path starting with /uploads/, convert to full backend URL
  if (imagePath.startsWith('/uploads/')) {
    try {
      const apiUrl = getApiBaseUrl();
      if (apiUrl && apiUrl.trim()) {
        const backendUrl = apiUrl.trim().replace(/\/$/, '');
        const fullUrl = `${backendUrl}${imagePath}`;
        console.log('[History] Converted image path to full URL:', fullUrl);
        return fullUrl;
      }
    } catch (error) {
      console.error('[History] Error getting API base URL:', error);
    }
    
    // Fallback: try to construct from current origin
    if (typeof window !== 'undefined') {
      if (window.location.origin.includes('localhost')) {
        // Development: use localhost:3001
        return `http://localhost:3001${imagePath}`;
      } else {
        // Production fallback: use current origin (may not work if backend is separate)
        console.warn('[History] Using current origin as fallback for image URL');
        return `${window.location.origin}${imagePath}`;
      }
    }
    
    // Server-side fallback
    return `http://localhost:3001${imagePath}`;
  }
  
  // If it's just a filename without /uploads/, try to construct the full path
  if (imagePath && !imagePath.includes('/') && !imagePath.startsWith('http')) {
    try {
      const apiUrl = getApiBaseUrl();
      if (apiUrl && apiUrl.trim()) {
        const backendUrl = apiUrl.trim().replace(/\/$/, '');
        const fullUrl = `${backendUrl}/uploads/${imagePath}`;
        console.log('[History] Constructed full URL from filename:', fullUrl);
        return fullUrl;
      }
    } catch (error) {
      console.error('[History] Error constructing URL from filename:', error);
    }
  }
  
  // Return as is if it doesn't match expected patterns
  console.warn('[History] Could not convert image path to full URL:', imagePath);
  return imagePath;
}

export default function HistoryPage() {
  const [user, setUser] = useState<User | null>(null);
  const [sessions, setSessions] = useState<HistorySession[]>([]);
  const [folders, setFolders] = useState<HistoryFolder[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedSession, setSelectedSession] = useState<HistorySession | null>(null);
  const [currentFolderId, setCurrentFolderId] = useState<number | undefined>(undefined);
  const [viewMode, setViewMode] = useState<ViewMode>('details');
  const [showCreateFolder, setShowCreateFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [editingFolder, setEditingFolder] = useState<HistoryFolder | null>(null);
  const [draggedItem, setDraggedItem] = useState<{ type: 'session' | 'folder'; id: number } | null>(null);
  const [showFolderImageUpload, setShowFolderImageUpload] = useState<number | null>(null);
  const [imageLoadErrors, setImageLoadErrors] = useState<Set<number>>(new Set());
  const [currentPageIndex, setCurrentPageIndex] = useState<number>(0);
  const [showPracticeModal, setShowPracticeModal] = useState(false);
  const [practiceProblems, setPracticeProblems] = useState<PracticeProblem[]>([]);
  const [generatingProblems, setGeneratingProblems] = useState(false);
  const [problemCount, setProblemCount] = useState(3);
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [sessionsData, foldersData] = await Promise.all([
        listHistorySessions(100, 0, currentFolderId),
        listHistoryFolders(currentFolderId),
      ]);
      setSessions(sessionsData);
      setFolders(foldersData);
    } catch (error) {
      console.error('Failed to load data:', error);
    } finally {
      setLoading(false);
    }
  }, [currentFolderId]);

  useEffect(() => {
    getCurrentUser().then((currentUser) => {
      if (!currentUser) {
        router.push('/login');
      } else {
        setUser(currentUser);
        loadData();
      }
    });
  }, [router, loadData]);

  const handleViewSession = async (sessionId: number) => {
    try {
      const session = await getHistorySession(sessionId);
      if (session) {
        setSelectedSession(session);
        // Reset to first page when viewing a new session
        setCurrentPageIndex(0);
      }
    } catch (error) {
      console.error('Failed to load session:', error);
    }
  };

  const goToPage = (index: number) => {
    if (selectedSession?.pages && index >= 0 && index < selectedSession.pages.length) {
      setCurrentPageIndex(index);
    }
  };

  const goToPreviousPage = () => {
    if (currentPageIndex > 0) {
      goToPage(currentPageIndex - 1);
    }
  };

  const goToNextPage = () => {
    if (selectedSession?.pages && currentPageIndex < selectedSession.pages.length - 1) {
      goToPage(currentPageIndex + 1);
    }
  };

  const handleDeleteSession = async (sessionId: number) => {
    if (!confirm('Are you sure you want to delete this session?')) {
      return;
    }

    try {
      const success = await deleteHistorySession(sessionId);
      if (success) {
        setSessions(sessions.filter((s) => s.id !== sessionId));
        if (selectedSession?.id === sessionId) {
          setSelectedSession(null);
        }
      }
    } catch (error) {
      console.error('Failed to delete session:', error);
    }
  };

  const handleCreateFolder = async () => {
    if (!newFolderName.trim()) {
      alert('Please enter a folder name');
      return;
    }

    try {
      const folderId = await createHistoryFolder(newFolderName.trim(), currentFolderId);
      if (folderId) {
        setNewFolderName('');
        setShowCreateFolder(false);
        loadData();
      }
    } catch (error) {
      console.error('Failed to create folder:', error);
      alert('Failed to create folder');
    }
  };

  const handleUpdateFolder = async (folder: HistoryFolder, updates: { name?: string; iconImageUrl?: string }) => {
    try {
      const success = await updateHistoryFolder(folder.id, updates);
      if (success) {
        setEditingFolder(null);
        loadData();
      }
    } catch (error) {
      console.error('Failed to update folder:', error);
      alert('Failed to update folder');
    }
  };

  const handleDeleteFolder = async (folderId: number) => {
    if (!confirm('Are you sure you want to delete this folder? All items inside will be moved to the parent folder.')) {
      return;
    }

    try {
      const success = await deleteHistoryFolder(folderId);
      if (success) {
        loadData();
      }
    } catch (error) {
      console.error('Failed to delete folder:', error);
      alert('Failed to delete folder');
    }
  };

  const handleDragStart = (e: React.DragEvent, type: 'session' | 'folder', id: number) => {
    setDraggedItem({ type, id });
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  };

  const handleDrop = async (e: React.DragEvent, targetFolderId?: number) => {
    e.preventDefault();
    if (!draggedItem) return;

    try {
      if (draggedItem.type === 'session') {
        await moveHistorySession(draggedItem.id, targetFolderId);
      } else if (draggedItem.type === 'folder') {
        await updateHistoryFolder(draggedItem.id, { parentFolderId: targetFolderId });
      }
      setDraggedItem(null);
      loadData();
    } catch (error) {
      console.error('Failed to move item:', error);
      alert('Failed to move item');
    }
  };

  const handleFolderImageUpload = async (folderId: number, file: File) => {
    try {
      // Convert file to base64 data URL
      const reader = new FileReader();
      reader.onloadend = async () => {
        const base64String = reader.result as string;
        await updateHistoryFolder(folderId, { iconImageUrl: base64String });
        setShowFolderImageUpload(null);
        loadData();
      };
      reader.readAsDataURL(file);
    } catch (error) {
      console.error('Failed to upload folder image:', error);
      alert('Failed to upload folder image');
    }
  };

  const [breadcrumbs, setBreadcrumbs] = useState<{ id?: number; name: string }[]>([]);

  useEffect(() => {
    const loadBreadcrumbs = async () => {
      const breadcrumbsList: { id?: number; name: string }[] = [{ name: 'Home' }];
      let folderId = currentFolderId;
      
      while (folderId) {
        const folder = await getHistoryFolder(folderId);
        if (folder) {
          breadcrumbsList.unshift({ id: folder.id, name: folder.name });
          folderId = folder.parentFolderId;
        } else {
          break;
        }
      }
      
      setBreadcrumbs(breadcrumbsList);
    };
    
    loadBreadcrumbs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentFolderId]);

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleString();
  };

  if (loading && !selectedSession) {
    return (
      <div className="min-h-screen bg-gray-50 p-8">
        <div className="max-w-7xl mx-auto">
          <div className="text-center text-gray-600">Loading...</div>
        </div>
      </div>
    );
  }

  if (selectedSession && !showPracticeModal) {
  return (
    <div className="min-h-screen bg-gray-50 p-8">
      <div className="max-w-7xl mx-auto">
            <div className="mb-6 flex items-center justify-between bg-white rounded-2xl shadow-soft p-6 hover:shadow-soft-lg transition-shadow duration-300 animate-slide-up">
              <div>
                <h2 className="text-2xl font-semibold text-gray-900">
                  <TextWithLaTeX text={selectedSession.title || 'Untitled Session'} />
                </h2>
              <p className="text-sm text-gray-500 mt-1">{formatDate(selectedSession.created_at)}</p>
              </div>
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-2 bg-gray-50 px-3 py-2 rounded-lg border border-gray-200">
                  <label htmlFor="problemCount" className="text-sm text-gray-600 whitespace-nowrap">
                    Problems:
                  </label>
                  <input
                    id="problemCount"
                    type="number"
                    min="1"
                    max="10"
                    value={problemCount}
                    onChange={(e) => {
                      const count = Math.min(Math.max(parseInt(e.target.value) || 3, 1), 10);
                      setProblemCount(count);
                    }}
                    className="w-16 px-2 py-1 border border-gray-300 rounded text-sm text-gray-900 bg-white"
                    disabled={generatingProblems}
                  />
                </div>
                <button
                  onClick={async () => {
                    if (!selectedSession) return;
                    setGeneratingProblems(true);
                    setShowPracticeModal(true);
                    try {
                      const problems = await generatePracticeProblems(selectedSession.id, problemCount);
                      setPracticeProblems(problems);
                    } catch (error) {
                      console.error('Failed to generate practice problems:', error);
                      alert('Failed to generate practice problems. Please try again.');
                      setShowPracticeModal(false);
                    } finally {
                      setGeneratingProblems(false);
                    }
                  }}
                  disabled={generatingProblems || !selectedSession.pages || selectedSession.pages.length === 0}
                  className="px-6 py-3 bg-green-600 text-white rounded-xl font-medium shadow-soft hover:bg-green-700 hover:shadow-soft-lg transform hover:scale-[1.02] active:scale-[0.98] transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100 flex items-center gap-2"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                  </svg>
                  Generate Similar Problems
                </button>
                <button
                  onClick={() => setSelectedSession(null)}
                  className="border-2 border-blue-600 text-blue-600 px-6 py-3 rounded-xl font-medium hover:bg-blue-600 hover:text-white transform hover:scale-[1.02] active:scale-[0.98] transition-all duration-200"
                >
                  Back
                </button>
                <button
                  onClick={() => handleDeleteSession(selectedSession.id)}
                  className="px-6 py-3 bg-red-600 text-white rounded-xl font-medium shadow-soft hover:bg-red-700 hover:shadow-soft-lg transform hover:scale-[1.02] active:scale-[0.98] transition-all duration-200"
                >
                  Delete
                </button>
              </div>
            </div>

          {selectedSession.initialProblem && (
            <div className="mb-6 p-6 bg-white rounded-xl border-l-4 border-blue-500 shadow-soft hover:shadow-soft-lg transition-shadow duration-300 animate-slide-up">
              <p className="font-semibold text-blue-900 mb-3">Initial Problem:</p>
              {selectedSession.initialProblem.startsWith('http://') || 
               selectedSession.initialProblem.startsWith('https://') || 
               selectedSession.initialProblem.startsWith('/uploads/') ? (
                // Display as image
                imageLoadErrors.has(selectedSession.id) ? (
                  // Image failed to load, show as text
                  <div className="text-gray-900 whitespace-pre-wrap">
                    <TextWithLaTeX text={selectedSession.initialProblem} />
                  </div>
                ) : (
                  <div className="mt-2 relative w-full">
                    <Image 
                      src={getImageUrl(selectedSession.initialProblem)} 
                      alt="Problem image"
                      width={800}
                      height={600}
                      className="max-w-full h-auto rounded-lg border border-gray-200 shadow-sm"
                      onError={() => {
                        // If image fails to load, mark this session's image as failed
                        setImageLoadErrors(prev => new Set(prev).add(selectedSession.id));
                      }}
                      unoptimized
                    />
                  </div>
                )
              ) : (
                // Display as text
                <div className="text-blue-800 whitespace-pre-wrap">
                  <TextWithLaTeX text={selectedSession.initialProblem} />
                </div>
              )}
            </div>
          )}
          {selectedSession.question && !selectedSession.initialProblem && (
            <div className="mb-6 p-6 bg-white rounded-xl shadow-soft hover:shadow-soft-lg transition-shadow duration-300 animate-slide-up">
              <p className="font-semibold text-blue-900 mb-2">Question:</p>
              <p className="text-gray-900">{selectedSession.question}</p>
            </div>
          )}

            {selectedSession.pages && selectedSession.pages.length > 0 ? (
              <div className="space-y-6">
                {/* Page Navigation Controls */}
                {selectedSession.pages.length > 1 && (
                  <div className="flex items-center justify-between bg-slate-50 rounded-xl p-4 mb-6 card animate-slide-up">
                    <button
                      onClick={goToPreviousPage}
                      disabled={currentPageIndex === 0}
                      className="px-4 py-2 bg-white text-slate-700 rounded-xl hover:bg-primary/10 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed transition-all duration-200 flex items-center gap-2 border-2 border-slate-200 hover:border-primary disabled:hover:border-slate-200"
                    >
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                      </svg>
                      Previous
                    </button>
                    
                    <div className="flex items-center gap-4">
                      <span className="text-sm text-gray-600 font-medium">
                        Page {currentPageIndex + 1} of {selectedSession.pages.length}
                      </span>
                      
                      {/* Page Dots */}
                      <div className="flex gap-1">
                        {selectedSession.pages.map((_, index) => (
                          <button
                            key={selectedSession.pages![index].id}
                            onClick={() => goToPage(index)}
                            className={`h-2 rounded-full transition-all duration-200 ${
                              index === currentPageIndex 
                                ? 'bg-blue-500 w-8' 
                                : 'bg-gray-300 hover:bg-blue-300 w-2'
                            }`}
                            title={`Go to page ${index + 1}`}
                          />
                        ))}
                      </div>
                    </div>
                    
                    <button
                      onClick={goToNextPage}
                      disabled={currentPageIndex === selectedSession.pages.length - 1}
                      className="px-4 py-2 bg-white text-gray-900 rounded-xl hover:bg-blue-50 disabled:bg-gray-200 disabled:text-gray-400 disabled:cursor-not-allowed transition-all duration-200 flex items-center gap-2 border-2 border-gray-200 hover:border-blue-600 disabled:hover:border-gray-200"
                    >
                      Next
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                      </svg>
                    </button>
                  </div>
                )}

                {/* Current Page Display */}
                {selectedSession.pages[currentPageIndex] && (
                  <div className="bg-white rounded-2xl shadow-soft p-6 hover:shadow-soft-lg transition-shadow duration-300 animate-slide-up">
                    <div className="mb-4 flex items-center justify-between">
                      <div>
                        {selectedSession.pages[currentPageIndex].question && (
                          <div className="mb-2 text-lg font-semibold text-gray-900">
                            Q: {selectedSession.pages[currentPageIndex].question}
                          </div>
                        )}
                        {selectedSession.pages.length > 1 && (
                          <div className="text-sm text-gray-500">
                            Page {currentPageIndex + 1} of {selectedSession.pages.length}
                          </div>
                        )}
                      </div>
                    </div>
                    
                    <div className="prose max-w-none">
                      <TextWithLaTeX text={selectedSession.pages[currentPageIndex].explanation} className="text-gray-900" />
                    </div>
                    
                    {selectedSession.pages[currentPageIndex].roughJSData && (
                      <div className="mt-6 p-4 bg-gray-50 rounded-lg">
                        <h3 className="text-lg font-semibold mb-3">Diagram</h3>
                        <RoughJSRenderer data={selectedSession.pages[currentPageIndex].roughJSData!} className="w-full" />
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <p className="text-gray-500">No pages in this session</p>
            )}
          </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 p-8">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="mb-8 flex items-center justify-between animate-slide-down">
          <div>
            <h1 className="text-4xl font-bold text-gray-900">History</h1>
            {/* Breadcrumbs */}
            <div className="mt-3 flex items-center gap-2 text-sm text-gray-600">
              {breadcrumbs.map((crumb, index) => (
                <span key={index} className="flex items-center gap-2">
                  {index > 0 && <span className="text-gray-400">/</span>}
                  <button
                    onClick={() => setCurrentFolderId(crumb.id)}
                    className="hover:text-blue-600 transition-colors font-medium"
                  >
                    {crumb.name}
                  </button>
                </span>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-4">
            {/* View Mode Toggle */}
            <div className="flex items-center gap-2 bg-white rounded-xl p-1 shadow-soft">
              <button
                onClick={() => setViewMode('details')}
                className={`px-3 py-1 rounded-lg transition-all duration-200 ${viewMode === 'details' ? 'bg-blue-600 text-white shadow-soft' : 'text-gray-600 hover:bg-gray-100'}`}
                title="Details View"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 10h16M4 14h16M4 18h16" />
                </svg>
              </button>
              <button
                onClick={() => setViewMode('icons')}
                className={`px-3 py-1 rounded-lg transition-all duration-200 ${viewMode === 'icons' ? 'bg-blue-600 text-white shadow-soft' : 'text-gray-600 hover:bg-gray-100'}`}
                title="Icons View"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" />
                </svg>
              </button>
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                console.log('[History] New Folder button clicked');
                setShowCreateFolder(true);
              }}
              disabled={loading}
              className="px-4 py-2 bg-blue-100 text-blue-700 rounded-xl hover:bg-blue-200 active:bg-blue-300 flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 font-medium cursor-pointer"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
              </svg>
              New Folder
            </button>
                <Link
                  href="/explain"
              className="bg-blue-600 text-white px-6 py-3 rounded-xl font-medium shadow-soft hover:bg-blue-700 hover:shadow-soft-lg transform hover:scale-[1.02] active:scale-[0.98] transition-all duration-200"
            >
              New Session
            </Link>
          </div>
        </div>

        {/* Create Folder Modal */}
        {showCreateFolder && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 animate-fade-in">
            <div className="bg-white rounded-2xl shadow-soft p-6 max-w-md w-full mx-4 hover:shadow-soft-lg transition-shadow duration-300 animate-scale-in">
              <h2 className="text-xl font-semibold mb-4">Create New Folder</h2>
              <input
                type="text"
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="Folder name"
                className="input-modern mb-4"
                autoFocus
                onKeyPress={(e) => {
                  if (e.key === 'Enter') {
                    handleCreateFolder();
                  }
                }}
              />
              <div className="flex gap-3 justify-end">
                <button
                  onClick={() => {
                    setShowCreateFolder(false);
                    setNewFolderName('');
                  }}
                  className="border-2 border-blue-600 text-blue-600 px-6 py-3 rounded-xl font-medium hover:bg-blue-600 hover:text-white transform hover:scale-[1.02] active:scale-[0.98] transition-all duration-200"
                >
                  Cancel
                </button>
                <button
                  onClick={handleCreateFolder}
                  className="bg-blue-600 text-white px-6 py-3 rounded-xl font-medium shadow-soft hover:bg-blue-700 hover:shadow-soft-lg transform hover:scale-[1.02] active:scale-[0.98] transition-all duration-200"
                >
                  Create
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Content */}
        {sessions.length === 0 && folders.length === 0 ? (
          <div className="bg-white rounded-2xl shadow-soft p-12 text-center hover:shadow-soft-lg transition-shadow duration-300 animate-fade-in">
            <p className="text-gray-600 text-xl font-medium mb-6">No items yet</p>
            <div className="mt-6 flex flex-wrap gap-4 justify-center">
              <button
                onClick={() => setShowCreateFolder(true)}
                className="border-2 border-blue-600 text-blue-600 px-6 py-3 rounded-xl font-medium hover:bg-blue-600 hover:text-white transform hover:scale-[1.02] active:scale-[0.98] transition-all duration-200"
              >
                Create Folder
              </button>
              <Link
                href="/explain"
                className="bg-blue-600 text-white px-6 py-3 rounded-xl font-medium shadow-soft hover:bg-blue-700 hover:shadow-soft-lg transform hover:scale-[1.02] active:scale-[0.98] transition-all duration-200"
                >
                  Start a new session
                </Link>
              </div>
          </div>
        ) : (
          <>
            {viewMode === 'details' ? (
              <div className="space-y-4">
                {/* Folders */}
                {folders.map((folder) => (
                  <div
                    key={folder.id}
                    draggable
                    onDragStart={(e) => handleDragStart(e, 'folder', folder.id)}
                    onDragOver={handleDragOver}
                    onDrop={(e) => {
                      e.stopPropagation();
                      handleDrop(e, folder.id);
                    }}
                    className="card p-6 hover:shadow-soft-lg transition-all duration-300 cursor-move animate-slide-up"
                  >
                    <div className="flex items-center justify-between">
                      <div
                        className="flex items-center gap-4 flex-1 cursor-pointer"
                        onClick={() => setCurrentFolderId(folder.id)}
                        onDragOver={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                        }}
                      >
                        {folder.iconImageUrl ? (
                          <Image
                            src={folder.iconImageUrl}
                            alt={folder.name}
                            width={48}
                            height={48}
                            className="w-12 h-12 object-cover rounded"
                            unoptimized
                          />
                        ) : (
                          <div className="w-12 h-12 bg-yellow-100 rounded flex items-center justify-center">
                            <svg className="w-8 h-8 text-yellow-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" />
                            </svg>
                          </div>
                        )}
                        <div>
                          <h3 className="text-lg font-semibold text-gray-900">{folder.name}</h3>
                          <p className="text-sm text-gray-500">Folder</p>
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <button
                          onClick={() => setEditingFolder(folder)}
                          className="px-3 py-1.5 text-sm bg-slate-100 text-slate-700 rounded-lg hover:bg-slate-200 transition-colors font-medium"
                        >
                          Edit
                        </button>
                        <button
                          onClick={() => handleDeleteFolder(folder.id)}
                          className="px-3 py-1.5 text-sm bg-secondary text-white rounded-lg hover:bg-secondary-dark transition-colors font-medium"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  </div>
                ))}

                {/* Sessions */}
                {sessions.map((session) => (
                <div
                  key={session.id}
                    draggable
                    onDragStart={(e) => handleDragStart(e, 'session', session.id)}
                    onDragOver={handleDragOver}
                    onDrop={(e) => {
                      e.stopPropagation();
                      handleDrop(e, currentFolderId);
                    }}
                    className="card p-6 hover:shadow-soft-lg transition-all duration-300 cursor-move animate-slide-up"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex-1">
                      <h3 className="text-xl font-semibold text-gray-900 mb-1">
                        <TextWithLaTeX text={session.title || 'Untitled Session'} />
                      </h3>
                      {session.domain && (
                        <span className="inline-block px-3 py-1 text-xs font-semibold text-blue-700 bg-blue-100 rounded-full mb-2">
                          {session.domain}
                        </span>
                      )}
                      {session.initialProblem ? (
                        session.initialProblem.startsWith('http://') || 
                        session.initialProblem.startsWith('https://') || 
                        session.initialProblem.startsWith('/uploads/') ? (
                          // Display thumbnail image
                          <div className="mb-2">
                            <img 
                              src={getImageUrl(session.initialProblem)} 
                              alt="Problem"
                              className="w-full h-32 object-cover rounded border border-gray-200"
                              onError={(e) => {
                                const target = e.target as HTMLImageElement;
                                target.style.display = 'none';
                              }}
                            />
                          </div>
                        ) : (
                          // Display text preview
                          <div className="text-gray-600 mb-2 line-clamp-2">
                            <TextWithLaTeX text={session.initialProblem} />
                          </div>
                        )
                      ) : session.question ? (
                        <p className="text-gray-600 mb-2 line-clamp-2">{session.question}</p>
                      ) : null}
                      <div className="flex items-center gap-4 text-sm text-gray-500">
                        <span>{formatDate(session.created_at)}</span>
                        <span>•</span>
                        <span>{session.page_count || 0} pages</span>
                      </div>
                    </div>
                    <div className="flex gap-3 ml-4">
                      <button
                        onClick={() => handleViewSession(session.id)}
                        className="bg-blue-600 text-white px-4 py-2 rounded-xl font-medium shadow-soft hover:bg-blue-700 hover:shadow-soft-lg transform hover:scale-[1.02] active:scale-[0.98] transition-all duration-200"
                      >
                        View
                      </button>
                      <button
                        onClick={() => handleDeleteSession(session.id)}
                        className="px-4 py-2 bg-red-600 text-white rounded-xl font-medium shadow-soft hover:bg-red-700 hover:shadow-soft-lg transform hover:scale-[1.02] active:scale-[0.98] transition-all duration-200"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                </div>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
                {/* Folders */}
                {folders.map((folder) => (
                  <div
                    key={folder.id}
                    draggable
                    onDragStart={(e) => handleDragStart(e, 'folder', folder.id)}
                    onDragOver={handleDragOver}
                    onDrop={(e) => {
                      e.stopPropagation();
                      handleDrop(e, folder.id);
                    }}
                    className="card p-4 hover:shadow-soft-lg transition-all duration-300 cursor-move text-center animate-scale-in"
                  >
                    <div
                      className="flex flex-col items-center cursor-pointer"
                      onClick={() => setCurrentFolderId(folder.id)}
                      onDragOver={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                      }}
                    >
                      {folder.iconImageUrl ? (
                        <img
                          src={folder.iconImageUrl}
                          alt={folder.name}
                          className="w-20 h-20 object-cover rounded mb-2"
                        />
                      ) : (
                        <div className="w-20 h-20 bg-yellow-100 rounded mb-2 flex items-center justify-center">
                          <svg className="w-12 h-12 text-yellow-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" />
                          </svg>
                        </div>
                      )}
                      <h3 className="text-sm font-semibold text-gray-900 truncate w-full">{folder.name}</h3>
                      <div className="mt-2 flex gap-1">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditingFolder(folder);
                          }}
                          className="px-2 py-1 text-xs bg-slate-100 text-slate-700 rounded-lg hover:bg-slate-200 transition-colors font-medium"
                        >
                          Edit
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteFolder(folder.id);
                          }}
                          className="px-2 py-1 text-xs bg-secondary text-white rounded-lg hover:bg-secondary-dark transition-colors font-medium"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  </div>
                ))}

                {/* Sessions */}
                {sessions.map((session) => (
                  <div
                    key={session.id}
                    draggable
                    onDragStart={(e) => handleDragStart(e, 'session', session.id)}
                    onDragOver={handleDragOver}
                    onDrop={(e) => {
                      e.stopPropagation();
                      handleDrop(e, currentFolderId);
                    }}
                    className="card p-4 hover:shadow-soft-lg transition-all duration-300 cursor-move text-center animate-scale-in"
                  >
                    <div className="flex flex-col items-center">
                      {session.initialProblem && (
                        session.initialProblem.startsWith('http://') || 
                        session.initialProblem.startsWith('https://') || 
                        session.initialProblem.startsWith('/uploads/') ? (
                          // Display image as icon
                          <div className="w-20 h-20 rounded mb-2 overflow-hidden border border-gray-200 flex items-center justify-center bg-gray-50 relative">
                            <img 
                              src={getImageUrl(session.initialProblem)} 
                              alt="Problem"
                              className="w-full h-full object-cover"
                              onError={(e) => {
                                // Hide image and show fallback icon
                                const target = e.target as HTMLImageElement;
                                target.style.display = 'none';
                                const parent = target.parentElement;
                                if (parent) {
                                  const fallback = parent.querySelector('.image-fallback');
                                  if (fallback) {
                                    (fallback as HTMLElement).style.display = 'flex';
                                  }
                                }
                              }}
                            />
                            <div className="image-fallback w-20 h-20 bg-blue-100 rounded absolute inset-0 items-center justify-center hidden">
                              <svg className="w-12 h-12 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                              </svg>
                            </div>
                          </div>
                        ) : (
                          // Default icon for text problems
                          <div className="w-20 h-20 bg-blue-100 rounded mb-2 flex items-center justify-center">
                            <svg className="w-12 h-12 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                            </svg>
                          </div>
                        )
                      )}
                      {!session.initialProblem && (
                        <div className="w-20 h-20 bg-blue-100 rounded mb-2 flex items-center justify-center">
                          <svg className="w-12 h-12 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                          </svg>
                        </div>
                      )}
                      <h3 className="text-sm font-semibold text-gray-900 truncate w-full mb-1">
                        <TextWithLaTeX text={session.title || 'Untitled Session'} />
                      </h3>
                      {session.domain && (
                        <span className="inline-block px-2 py-0.5 text-xs font-semibold text-blue-700 bg-blue-100 rounded-full mb-1">
                          {session.domain}
                        </span>
                      )}
                      {session.initialProblem && !session.initialProblem.startsWith('http://') && 
                       !session.initialProblem.startsWith('https://') && 
                       !session.initialProblem.startsWith('/uploads/') && (
                        // Display text preview for non-image problems
                        <p className="text-xs text-gray-600 mb-1 line-clamp-2">
                          {session.initialProblem.substring(0, 50)}...
                        </p>
                      )}
                      <p className="text-xs text-gray-500 mb-2">{session.page_count || 0} pages</p>
                      <div className="flex gap-2">
                        <button
                          onClick={() => handleViewSession(session.id)}
                          className="px-3 py-1.5 text-xs bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium"
                        >
                          View
                        </button>
                        <button
                          onClick={() => handleDeleteSession(session.id)}
                          className="px-3 py-1.5 text-xs bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors font-medium"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {/* Edit Folder Modal */}
        {editingFolder && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 animate-fade-in">
            <div className="bg-white rounded-2xl shadow-soft p-6 max-w-md w-full mx-4 hover:shadow-soft-lg transition-shadow duration-300 animate-scale-in">
              <h2 className="text-xl font-semibold mb-4">Edit Folder</h2>
              <input
                type="text"
                value={editingFolder.name}
                onChange={(e) => setEditingFolder({ ...editingFolder, name: e.target.value })}
                className="input-modern mb-4"
                autoFocus
              />
              <div className="mb-4">
                <label className="block text-sm font-medium text-gray-700 mb-2">Folder Icon</label>
                {editingFolder.iconImageUrl && (
                  <img
                    src={editingFolder.iconImageUrl}
                    alt={editingFolder.name}
                    className="w-20 h-20 object-cover rounded mb-2"
                  />
                )}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      handleFolderImageUpload(editingFolder.id, file);
                    }
                  }}
                />
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="border-2 border-blue-600 text-blue-600 px-6 py-3 rounded-xl font-medium hover:bg-blue-600 hover:text-white transform hover:scale-[1.02] active:scale-[0.98] transition-all duration-200"
                >
                  {editingFolder.iconImageUrl ? 'Change Image' : 'Upload Image'}
                </button>
              </div>
              <div className="flex gap-3 justify-end">
                <button
                  onClick={() => setEditingFolder(null)}
                  className="border-2 border-blue-600 text-blue-600 px-6 py-3 rounded-xl font-medium hover:bg-blue-600 hover:text-white transform hover:scale-[1.02] active:scale-[0.98] transition-all duration-200"
                >
                  Cancel
                </button>
                <button
                  onClick={() => handleUpdateFolder(editingFolder, { name: editingFolder.name })}
                  className="bg-blue-600 text-white px-6 py-3 rounded-xl font-medium shadow-soft hover:bg-blue-700 hover:shadow-soft-lg transform hover:scale-[1.02] active:scale-[0.98] transition-all duration-200"
                >
                  Save
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Drop Zone for Root */}
        {draggedItem && (
          <div
            className="fixed bottom-4 left-1/2 transform -translate-x-1/2 bg-blue-600 text-white px-6 py-3 rounded-xl shadow-soft-lg z-40 animate-slide-up font-medium"
            onDragOver={handleDragOver}
            onDrop={(e) => handleDrop(e, undefined)}
          >
            Drop here to move to root folder
          </div>
        )}

        {/* Practice Problem Modal */}
        {showPracticeModal && (
          <PracticeProblemModal
            problems={practiceProblems}
            onClose={() => {
              setShowPracticeModal(false);
              setPracticeProblems([]);
            }}
            onGenerateMore={async () => {
              if (!selectedSession) return;
              setGeneratingProblems(true);
              try {
                const problems = await generatePracticeProblems(selectedSession.id, problemCount);
                setPracticeProblems(problems);
              } catch (error) {
                console.error('Failed to generate practice problems:', error);
                alert('Failed to generate practice problems. Please try again.');
              } finally {
                setGeneratingProblems(false);
              }
            }}
            generating={generatingProblems}
            problemCount={problemCount}
            onProblemCountChange={setProblemCount}
          />
        )}
      </div>
    </div>
  );
}
