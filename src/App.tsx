import {Suspense, lazy, useEffect, useMemo, useState} from 'react';
import {APIProvider} from '@vis.gl/react-google-maps';
import {onAuthStateChanged, signOut, type User} from 'firebase/auth';
import {auth} from './lib/firebase';
import {JOBS} from './data/catalog';
import {
  getFriendlyFirestoreMessage,
  loadPendingPortalRole,
  mapFirestoreJobToListing,
  submitOrUpdateApplication,
  subscribeEmployerApplications,
  subscribeEmployerJobs,
  subscribeMyResume,
  subscribeOpenJobs,
  subscribeSeekerApplications,
  subscribeSharedResumes,
  subscribeUserProfile,
} from './lib/firestore';
import {Navbar} from './components/Navbar';
import {Footer} from './components/Footer';
import {ChatHireWidget} from './components/ChatHireWidget';
import {HomePage} from './pages/HomePage';

const JobsPage = lazy(() =>
  import('./pages/JobsPage').then((m) => ({default: m.JobsPage})),
);
const CompaniesPage = lazy(() =>
  import('./pages/CompaniesPage').then((m) => ({default: m.CompaniesPage})),
);
const MatchPage = lazy(() =>
  import('./pages/MatchPage').then((m) => ({default: m.MatchPage})),
);
const AboutPage = lazy(() =>
  import('./pages/AboutPage').then((m) => ({default: m.AboutPage})),
);
const JoinPortalPage = lazy(() =>
  import('./pages/JoinPortalPage').then((m) => ({default: m.JoinPortalPage})),
);
const DashboardPage = lazy(() =>
  import('./pages/DashboardPage').then((m) => ({default: m.DashboardPage})),
);
const ChatHireWorkspace = lazy(() =>
  import('./components/ChatHireWorkspace').then((m) => ({default: m.ChatHireWorkspace})),
);
const VoiceAssistantWidget = lazy(() =>
  import('./components/VoiceAssistantWidget').then((m) => ({default: m.VoiceAssistantWidget})),
);
const JobDetailDrawer = lazy(() =>
  import('./components/JobDetailDrawer').then((m) => ({default: m.JobDetailDrawer})),
);
const ApplyModal = lazy(() =>
  import('./components/ApplyModal').then((m) => ({default: m.ApplyModal})),
);
import type {
  ApplicationRecord,
  CandidateResume,
  ChatHireMessage,
  ChatHireThread,
  FirestoreJob,
  JobListing,
  JobSearchSeed,
  RouteView,
  UserProfile,
  UserRole,
  VoiceFilterCriteria,
} from './types';

const SAVED_STORAGE_KEY = 'hireai_saved_jobs';
const CHAT_STORAGE_KEY = 'hireai_chat_hire_threads';
const MAX_CHAT_THREADS = 30;
const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) ?? '';

function createEmptyChatThread(): ChatHireThread {
  return {
    id: `chat_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    title: 'New chat',
    messages: [],
    updatedAt: Date.now(),
  };
}

function loadChatThreads(): ChatHireThread[] {
  try {
    const raw = localStorage.getItem(CHAT_STORAGE_KEY);
    if (!raw) return [createEmptyChatThread()];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return [createEmptyChatThread()];
    }
    const valid = parsed.filter(
      (item): item is ChatHireThread =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as ChatHireThread).id === 'string' &&
        typeof (item as ChatHireThread).title === 'string' &&
        Array.isArray((item as ChatHireThread).messages),
    );
    return valid.length > 0 ? valid.slice(0, MAX_CHAT_THREADS) : [createEmptyChatThread()];
  } catch {
    return [createEmptyChatThread()];
  }
}

function loadSavedIds(): string[] {
  try {
    const raw = localStorage.getItem(SAVED_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [view, setView] = useState<RouteView>('home');
  const [matchTab, setMatchTab] = useState<'candidate' | 'recruiter'>('candidate');
  const [matchSeed, setMatchSeed] = useState(0);
  const [selectedCompanySlug, setSelectedCompanySlug] = useState<string | null>(null);
  const [searchSeed, setSearchSeed] = useState<JobSearchSeed>({
    query: '',
    location: '',
    department: 'All',
    workMode: 'All',
    seniority: 'All',
    minSalary: null,
    key: 0,
  });
  const [authKey, setAuthKey] = useState(0);

  const [user, setUser] = useState<User | null>(null);
  const [emailVerified, setEmailVerified] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [portalCheckPending, setPortalCheckPending] = useState(false);

  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [pendingRole, setPendingRole] = useState<UserRole>('seeker');

  const [publicJobs, setPublicJobs] = useState<FirestoreJob[]>([]);
  const [employerJobs, setEmployerJobs] = useState<FirestoreJob[]>([]);
  const [seekerApplications, setSeekerApplications] = useState<ApplicationRecord[]>([]);
  const [employerApplications, setEmployerApplications] = useState<ApplicationRecord[]>([]);
  const [myResume, setMyResume] = useState<CandidateResume | null>(null);
  const [sharedResumes, setSharedResumes] = useState<CandidateResume[]>([]);
  const [syncError, setSyncError] = useState('');
  const [resumeSyncError, setResumeSyncError] = useState('');

  const [savedIdsArray, setSavedIdsArray] = useState<string[]>(() => loadSavedIds());
  const [chatThreads, setChatThreads] = useState<ChatHireThread[]>(() => loadChatThreads());
  const [activeChatThreadId, setActiveChatThreadId] = useState<string>(
    () => chatThreads[0]?.id ?? '',
  );
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [detailJob, setDetailJob] = useState<JobListing | null>(null);
  const [applyJob, setApplyJob] = useState<JobListing | null>(null);
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);
  const [mapsActivated, setMapsActivated] = useState(false);

  const needsMaps =
    view === 'companies' ||
    view === 'company' ||
    Boolean(detailJob) ||
    Boolean(applyJob);

  useEffect(() => {
    if (needsMaps && !mapsActivated) {
      setMapsActivated(true);
    }
  }, [needsMaps, mapsActivated]);

  useEffect(() => {
    const handleQuota = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuota);
  }, []);

  // Clean up any legacy local-only profile or application keys
  useEffect(() => {
    try {
      localStorage.removeItem('hireai_member_profile');
      localStorage.removeItem('hireai_applications');
    } catch {
      // Ignore storage access errors
    }

    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setEmailVerified(Boolean(currentUser?.emailVerified));
      setAuthReady(true);
    });

    return unsubscribe;
  }, []);

  // Subscribe to open employer-posted jobs in Firestore
  useEffect(() => {
    const unsubscribe = subscribeOpenJobs(
      (jobs) => {
        setPublicJobs(jobs);
      },
      (err) => {
        console.warn('Open jobs listener error:', err);
      },
    );
    return unsubscribe;
  }, []);

  // Subscribe to authenticated user's profile (`users/{uid}`)
  const uid = user?.uid;
  const isVerifiedMember = Boolean(user && emailVerified);
  useEffect(() => {
    if (!authReady || !uid || !emailVerified) {
      setUserProfile(null);
      setProfileLoading(false);
      setSeekerApplications([]);
      setEmployerJobs([]);
      setEmployerApplications([]);
      setMyResume(null);
      setSharedResumes([]);
      setSyncError('');
      setResumeSyncError('');
      return;
    }

    const savedPortalRole = loadPendingPortalRole(uid);
    if (savedPortalRole) {
      setPendingRole(savedPortalRole);
    }

    setProfileLoading(true);
    setSyncError('');
    const unsubscribe = subscribeUserProfile(
      uid,
      (profile) => {
        setUserProfile(profile);
        setProfileLoading(false);
      },
      (err) => {
        setProfileLoading(false);
        setSyncError(getFriendlyFirestoreMessage(err));
      },
    );
    return unsubscribe;
  }, [authReady, uid, emailVerified]);

  // Subscribe to role-scoped Firestore collections
  const role = userProfile?.role;
  useEffect(() => {
    if (!authReady || !uid || !emailVerified || profileLoading) {
      setSeekerApplications([]);
      setEmployerJobs([]);
      setEmployerApplications([]);
      setMyResume(null);
      setSharedResumes([]);
      setResumeSyncError('');
      return;
    }

    if (role === 'employer') {
      setSeekerApplications([]);
      setMyResume(null);
      setResumeSyncError('');
      const unsubJobs = subscribeEmployerJobs(
        uid,
        (jobs) => setEmployerJobs(jobs),
        (err) => setSyncError(getFriendlyFirestoreMessage(err)),
      );
      const unsubApps = subscribeEmployerApplications(
        uid,
        (apps) => setEmployerApplications(apps),
        (err) => setSyncError(getFriendlyFirestoreMessage(err)),
      );
      const unsubResumes = subscribeSharedResumes(
        (resumes) => {
          setSharedResumes(resumes);
          setResumeSyncError('');
        },
        (err) => setResumeSyncError(getFriendlyFirestoreMessage(err)),
      );
      return () => {
        unsubJobs();
        unsubApps();
        unsubResumes();
      };
    }

    setEmployerJobs([]);
    setEmployerApplications([]);
    setSharedResumes([]);
    setResumeSyncError('');
    const unsubSeekerApps = subscribeSeekerApplications(
      uid,
      (apps) => setSeekerApplications(apps),
      (err) => setSyncError(getFriendlyFirestoreMessage(err)),
    );
    const unsubMyResume = subscribeMyResume(
      uid,
      (resume) => {
        setMyResume(resume);
        setResumeSyncError('');
      },
      (err) => setResumeSyncError(getFriendlyFirestoreMessage(err)),
    );
    return () => {
      unsubSeekerApps();
      unsubMyResume();
    };
  }, [authReady, uid, emailVerified, role, profileLoading]);

  useEffect(() => {
    try {
      localStorage.setItem(SAVED_STORAGE_KEY, JSON.stringify(savedIdsArray));
    } catch {
      // Ignore storage quota errors
    }
  }, [savedIdsArray]);

  useEffect(() => {
    try {
      localStorage.setItem(
        CHAT_STORAGE_KEY,
        JSON.stringify(chatThreads.slice(0, MAX_CHAT_THREADS)),
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [chatThreads]);

  useEffect(() => {
    if (!chatThreads.some((t) => t.id === activeChatThreadId) && chatThreads[0]) {
      setActiveChatThreadId(chatThreads[0].id);
    }
  }, [chatThreads, activeChatThreadId]);

  const allJobs = useMemo<JobListing[]>(() => {
    const liveListings = publicJobs.map(mapFirestoreJobToListing);
    return [...liveListings, ...JOBS];
  }, [publicJobs]);

  const savedJobIds = useMemo(() => new Set(savedIdsArray), [savedIdsArray]);
  const appliedJobIds = useMemo(
    () => new Set(seekerApplications.map((a) => a.jobId)),
    [seekerApplications],
  );

  const navigate = (nextView: RouteView) => {
    if (nextView === 'companies') {
      setSelectedCompanySlug(null);
    }
    if (nextView === 'match') {
      setMatchTab('candidate');
      setMatchSeed((s) => s + 1);
    }
    if (nextView === 'join' && isVerifiedMember) {
      setView('dashboard');
      window.scrollTo({top: 0, behavior: 'smooth'});
      return;
    }
    if (nextView === 'dashboard' && !isVerifiedMember) {
      setView('join');
      window.scrollTo({top: 0, behavior: 'smooth'});
      return;
    }
    setView(nextView);
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

  const openRankApplicants = () => {
    setMatchTab('recruiter');
    setMatchSeed((s) => s + 1);
    setView('match');
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

  const openCompany = (slug: string) => {
    setSelectedCompanySlug(slug);
    setView('company');
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

  const handleHeroSearch = (query: string, location: string) => {
    setSearchSeed((prev) => ({
      query,
      location,
      department: 'All',
      workMode: 'All',
      seniority: 'All',
      minSalary: null,
      key: prev.key + 1,
    }));
    setView('jobs');
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

  const handleApplyVoiceFilters = (filters: VoiceFilterCriteria) => {
    setSearchSeed((prev) => ({
      query: filters.query,
      location: filters.location,
      department: filters.department,
      workMode: filters.workMode,
      seniority: filters.seniority,
      minSalary: filters.minSalary,
      key: prev.key + 1,
    }));
    setView('jobs');
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

  const handleAuthSuccess = (verifiedUser: User, portalRole: UserRole) => {
    setPortalCheckPending(false);
    setUser(verifiedUser);
    setEmailVerified(Boolean(verifiedUser.emailVerified));
    setPendingRole(portalRole);
    setAuthReady(true);
    setView('dashboard');
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

  const handleLogout = async () => {
    await signOut(auth).catch(() => {});
    setPortalCheckPending(false);
    setUser(null);
    setEmailVerified(false);
    setAuthKey((k) => k + 1);
    setView('join');
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

  const toggleSave = (jobId: string) => {
    setSavedIdsArray((prev) =>
      prev.includes(jobId) ? prev.filter((id) => id !== jobId) : [...prev, jobId],
    );
  };

  const createChatThread = (): string => {
    const fresh = createEmptyChatThread();
    setChatThreads((prev) => [fresh, ...prev].slice(0, MAX_CHAT_THREADS));
    setActiveChatThreadId(fresh.id);
    return fresh.id;
  };

  const deleteChatThread = (threadId: string) => {
    const remaining = chatThreads.filter((t) => t.id !== threadId);
    if (remaining.length === 0) {
      const fresh = createEmptyChatThread();
      setChatThreads([fresh]);
      setActiveChatThreadId(fresh.id);
      return;
    }
    setChatThreads(remaining);
    if (activeChatThreadId === threadId) {
      setActiveChatThreadId(remaining[0].id);
    }
  };

  const updateChatMessages = (
    threadId: string,
    messages: ChatHireMessage[],
    titleHint?: string,
  ) => {
    const trimmedHint = titleHint?.trim();
    const derivedTitle = trimmedHint
      ? trimmedHint.length > 48
        ? `${trimmedHint.slice(0, 48).trim()}...`
        : trimmedHint
      : undefined;

    setChatThreads((prev) =>
      prev.map((thread) =>
        thread.id === threadId
          ? {
              ...thread,
              title:
                thread.title === 'New chat' && derivedTitle
                  ? derivedTitle
                  : thread.title,
              messages,
              updatedAt: Date.now(),
            }
          : thread,
      ),
    );
  };

  const handleSubmitApplication = async (payload: {
    job: JobListing;
    fullName: string;
    email: string;
    portfolioUrl: string;
    note: string;
    resumeSummary?: string;
    skills?: string[];
    yearsExperience?: number;
    expectedSalary?: number;
    expectedCurrency?: 'INR' | 'USD' | 'EUR' | 'GBP' | 'CAD';
    isUpdate: boolean;
  }) => {
    if (!user || !emailVerified) {
      throw new Error('Please sign in and verify your email to submit an application.');
    }

    const jobSource = payload.job.source === 'firestore' ? 'firestore' : 'catalog';
    const employerId =
      jobSource === 'firestore' ? (payload.job.employerId ?? '') : 'catalog';

    await submitOrUpdateApplication(
      {
        applicantId: user.uid,
        employerId,
        jobSource,
        jobId: payload.job.id,
        jobTitle: payload.job.title,
        companyName: payload.job.companyName,
        fullName: payload.fullName,
        email: payload.email,
        portfolioUrl: payload.portfolioUrl,
        note: payload.note,
        resumeSummary: payload.resumeSummary,
        skills: payload.skills,
        yearsExperience: payload.yearsExperience,
        expectedSalary: payload.expectedSalary,
        expectedCurrency: payload.expectedCurrency,
      },
      payload.isUpdate,
    );
  };

  const existingApplication = applyJob
    ? seekerApplications.find((a) => a.jobId === applyJob.id)
    : undefined;

  const appShell = (
    <div className="flex min-h-screen flex-col bg-[#fbf9f7] text-[#1f2024]">
      {mapsQuotaExceeded && (
        <div
          role="alert"
          className="sticky top-0 z-50 border-b border-amber-300 bg-amber-50 px-4 py-2.5 text-center text-xs font-medium text-amber-950"
        >
          Google Maps Platform quota reached. If you are the app owner, visit{' '}
          <a
            href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
            target="_blank"
            rel="noopener noreferrer"
            className="underline underline-offset-2 hover:text-amber-800"
          >
            maps developer site
          </a>{' '}
          for instructions to update your account.
        </div>
      )}

      <Navbar
        currentView={view}
        matchTab={matchTab}
        onNavigate={navigate}
        onOpenRank={openRankApplicants}
        hasMember={isVerifiedMember}
      />

      <main className="flex-1">
        {view === 'home' && (
          <HomePage
            jobs={allJobs}
            savedJobIds={savedJobIds}
            appliedJobIds={appliedJobIds}
            onSearchJobs={handleHeroSearch}
            onNavigate={navigate}
            onToggleSave={toggleSave}
            onOpenDetail={setDetailJob}
            onApply={(job) => {
              setDetailJob(null);
              setApplyJob(job);
            }}
            onOpenCompany={openCompany}
          />
        )}

        {view !== 'home' && (
          <Suspense
            fallback={
              <div className="mx-auto max-w-6xl px-6 py-20 text-center text-sm text-[#5a5e68]">
                Loading view...
              </div>
            }
          >
            {view === 'jobs' && (
              <JobsPage
                key={searchSeed.key}
                jobs={allJobs}
                initialQuery={searchSeed.query}
                initialLocation={searchSeed.location}
                initialDepartment={searchSeed.department}
                initialWorkMode={searchSeed.workMode}
                initialSeniority={searchSeed.seniority}
                initialMinSalary={searchSeed.minSalary}
                savedJobIds={savedJobIds}
                applications={seekerApplications}
                onToggleSave={toggleSave}
                onOpenDetail={setDetailJob}
                onApply={(job) => {
                  setDetailJob(null);
                  setApplyJob(job);
                }}
                onOpenCompany={openCompany}
                onNavigate={navigate}
                onOpenVoiceAssistant={() => setVoiceOpen(true)}
              />
            )}

            {(view === 'companies' || view === 'company') && (
              <CompaniesPage
                selectedSlug={view === 'company' ? selectedCompanySlug : null}
                savedJobIds={savedJobIds}
                appliedJobIds={appliedJobIds}
                onSelectCompany={(slug) => {
                  if (slug) {
                    openCompany(slug);
                  } else {
                    navigate('companies');
                  }
                }}
                onToggleSave={toggleSave}
                onOpenDetail={setDetailJob}
                onApply={(job) => {
                  setDetailJob(null);
                  setApplyJob(job);
                }}
                onOpenVoiceAssistant={() => setVoiceOpen(true)}
              />
            )}

            {view === 'match' && (
              <MatchPage
                key={matchSeed}
                initialTab={matchTab}
                appliedJobIds={appliedJobIds}
                userProfile={userProfile}
                employerJobs={employerJobs}
                employerApplications={employerApplications}
                onApply={(job) => {
                  setDetailJob(null);
                  setApplyJob(job);
                }}
                onOpenDetail={setDetailJob}
                onOpenCompany={openCompany}
                onNavigate={navigate}
              />
            )}

            {view === 'chat' && (
              <div className="h-[calc(100vh-4rem)] overflow-hidden">
                <ChatHireWorkspace
                  mode="page"
                  threads={chatThreads}
                  activeThreadId={activeChatThreadId}
                  onSelectThread={setActiveChatThreadId}
                  onCreateThread={createChatThread}
                  onDeleteThread={deleteChatThread}
                  onUpdateMessages={updateChatMessages}
                />
              </div>
            )}

            {view === 'about' && <AboutPage onNavigate={navigate} />}

            {(view === 'join' || view === 'dashboard') && (
              <>
                {!authReady ? (
                  <div className="mx-auto max-w-5xl px-6 py-24 text-center text-sm text-[#5a5e68]">
                    Checking session...
                  </div>
                ) : isVerifiedMember && user && !portalCheckPending ? (
                  <DashboardPage
                    user={user}
                    userProfile={userProfile}
                    profileLoading={profileLoading}
                    initialRole={pendingRole}
                    allJobs={allJobs}
                    employerJobs={employerJobs}
                    seekerApplications={seekerApplications}
                    employerApplications={employerApplications}
                    myResume={myResume}
                    sharedResumes={sharedResumes}
                    savedJobIds={savedJobIds}
                    syncError={syncError}
                    resumeSyncError={resumeSyncError}
                    onLogout={handleLogout}
                    onNavigate={navigate}
                    onOpenDetail={setDetailJob}
                    onApply={(job) => {
                      setDetailJob(null);
                      setApplyJob(job);
                    }}
                  />
                ) : (
                  <JoinPortalPage
                    key={authKey}
                    initialMode="login"
                    initialPortal={pendingRole}
                    unverifiedUser={user && !emailVerified ? user : null}
                    onAuthSuccess={handleAuthSuccess}
                    onPortalCheckChange={setPortalCheckPending}
                    onSignedOut={() => {
                      setPortalCheckPending(false);
                      setUser(null);
                      setEmailVerified(false);
                    }}
                  />
                )}
              </>
            )}
          </Suspense>
        )}
      </main>

      {view !== 'chat' && <Footer onNavigate={navigate} />}

      {view !== 'chat' && (
        <ChatHireWidget
          threads={chatThreads}
          activeThreadId={activeChatThreadId}
          onSelectThread={setActiveChatThreadId}
          onCreateThread={createChatThread}
          onDeleteThread={deleteChatThread}
          onUpdateMessages={updateChatMessages}
          onExpandToPage={() => navigate('chat')}
          onOpenVoiceAssistant={() => setVoiceOpen(true)}
        />
      )}

      {voiceOpen && (
        <Suspense fallback={null}>
          <VoiceAssistantWidget
            open={voiceOpen}
            onClose={() => setVoiceOpen(false)}
            jobs={allJobs}
            onApplyFilters={handleApplyVoiceFilters}
            onOpenCompany={openCompany}
            onApplyJob={(job) => {
              setDetailJob(null);
              setApplyJob(job);
            }}
            onOpenDetail={setDetailJob}
          />
        </Suspense>
      )}

      {detailJob && (
        <Suspense fallback={null}>
          <JobDetailDrawer
            job={detailJob}
            isSaved={savedJobIds.has(detailJob.id)}
            hasApplied={appliedJobIds.has(detailJob.id)}
            onClose={() => setDetailJob(null)}
            onToggleSave={toggleSave}
            onApply={(job) => {
              setDetailJob(null);
              setApplyJob(job);
            }}
            onOpenCompany={openCompany}
          />
        </Suspense>
      )}

      {applyJob && (
        <Suspense fallback={null}>
          <ApplyModal
            job={applyJob}
            user={user}
            isEmailVerified={isVerifiedMember}
            userProfile={userProfile}
            existingApplication={existingApplication}
            onClose={() => setApplyJob(null)}
            onNavigateToAuth={() => navigate('join')}
            onSubmitApplication={handleSubmitApplication}
          />
        </Suspense>
      )}
    </div>
  );

  if (MAPS_API_KEY && mapsActivated) {
    return (
      <APIProvider apiKey={MAPS_API_KEY} language="en" region="IN">
        {appShell}
      </APIProvider>
    );
  }

  return appShell;
}
