import React, { useEffect, useState, useRef, lazy, Suspense } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import { useAuth } from './context/AuthContext'
import { wakeUpBackend } from './services/api'
import ScrollToTop from './components/shared/ScrollToTop'
import ErrorBoundary from './components/shared/ErrorBoundary'

// Route-level code splitting — each role only downloads its own pages
const Login = lazy(() => import('./pages/Login'))
const Register = lazy(() => import('./pages/Register'))
const ForgotPassword = lazy(() => import('./pages/auth/ForgotPassword/ForgotPassword'))
const ResetPassword = lazy(() => import('./pages/auth/ResetPassword/ResetPassword'))
const VerifyEmail = lazy(() => import('./pages/auth/VerifyEmail/VerifyEmail'))
const Settings = lazy(() => import('./pages/Settings/Settings'))

const AdminDashboard = lazy(() => import('./pages/admin/Dashboard'))
const AdminUsers = lazy(() => import('./pages/admin/Users'))
const AdminClasses = lazy(() => import('./pages/admin/Classes'))
const NewClass = lazy(() => import('./pages/admin/Classes/NewClass'))
const AdminClassDetail = lazy(() => import('./pages/admin/Classes/AdminClassDetail'))

const TeacherDashboard = lazy(() => import('./pages/teacher/Dashboard/TeacherDashboard'))
const TeacherClasses = lazy(() => import('./pages/teacher/Classes/TeacherClasses'))
const TeacherClassDetail = lazy(() => import('./pages/teacher/Classes/TeacherClassDetail'))
const TeacherAnnouncements = lazy(() => import('./pages/teacher/Announcements/TeacherAnnouncements'))
const NewAnnouncement = lazy(() => import('./pages/teacher/Announcements/New/NewAnnouncement'))
const TeacherFiles = lazy(() => import('./pages/teacher/Files/TeacherFiles'))
const TeacherQuiz = lazy(() => import('./pages/teacher/Quiz/TeacherQuiz'))
const TeacherAnalytics = lazy(() => import('./pages/teacher/Analytics/TeacherAnalytics'))

const StudentDashboard = lazy(() => import('./pages/student/Dashboard/StudentDashboard'))
const StudentClasses = lazy(() => import('./pages/student/Classes/StudentClasses'))
const StudentAnnouncements = lazy(() => import('./pages/student/Announcements/StudentAnnouncements'))
const AnnouncementDetail = lazy(() => import('./pages/student/Announcements/Detail/AnnouncementDetail'))
const StudentFiles = lazy(() => import('./pages/student/Files/StudentFiles'))
const StudentQuiz = lazy(() => import('./pages/student/Quiz/StudentQuiz'))
const TakeQuiz = lazy(() => import('./pages/student/Quiz/TakeQuiz'))
const StudentResults = lazy(() => import('./pages/student/Results/StudentResults'))

import ProtectedRoute from './components/shared/ProtectedRoute'
import { SessionTimeoutManager } from './components/shared/SessionTimeout'
import './App.css'

const PageLoader = () => (
  <div
    role="status"
    aria-live="polite"
    style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: '100vh',
      background: 'var(--color-canvas)',
      color: 'var(--color-muted)',
      fontFamily: 'var(--font-body)',
      fontSize: '14px'
    }}
  >
    Loading…
  </div>
)

const Unauthorized = () => (
  <main
    id="main-content"
    role="main"
    aria-label="Access denied"
    tabIndex={-1}
    style={{
      display: 'flex', flexDirection: 'column', alignItems: 'center',
      justifyContent: 'center', minHeight: '100vh',
      background: 'var(--color-canvas)', gap: '16px',
      padding: '24px', textAlign: 'center'
    }}
  >
    <h1 style={{ fontFamily: 'var(--font-display)', fontSize: '64px',
      color: 'var(--color-primary)', margin: 0 }}>403</h1>
    <h2 style={{ fontFamily: 'var(--font-display)',
      color: 'var(--color-ink)', margin: 0 }}>Access Denied</h2>
    <p style={{ fontFamily: 'var(--font-body)',
      color: 'var(--color-muted)', margin: 0 }}>
      You don&apos;t have permission to view this page.
    </p>
    <a
      href="/dashboard"
      style={{ color: 'var(--color-primary)',
      fontFamily: 'var(--font-body)', fontWeight: 'bold' }}
      aria-label="Go to dashboard"
    >
      &#8592; Go to Dashboard
    </a>
  </main>
)

const NotFound = () => (
  <main
    id="main-content"
    role="main"
    aria-label="Page not found"
    tabIndex={-1}
    style={{
      display: 'flex', flexDirection: 'column', alignItems: 'center',
      justifyContent: 'center', minHeight: '100vh',
      background: 'var(--color-canvas)', gap: '16px',
      padding: '24px', textAlign: 'center'
    }}
  >
    <span style={{
      fontFamily: 'var(--font-display)', fontSize: '13px',
      fontWeight: 'bold', color: 'var(--color-primary)',
      letterSpacing: '0.08em', textTransform: 'uppercase'
    }}>
      TutorSpace
    </span>
    <h1 style={{ fontFamily: 'var(--font-display)', fontSize: '64px',
      color: 'var(--color-primary)', margin: 0, lineHeight: 1.1 }}>404</h1>
    <h2 style={{ fontFamily: 'var(--font-display)',
      color: 'var(--color-ink)', margin: 0 }}>Page Not Found</h2>
    <p style={{ fontFamily: 'var(--font-body)',
      color: 'var(--color-muted)', margin: 0, maxWidth: '420px', lineHeight: 1.6 }}>
      The page you&apos;re looking for doesn&apos;t exist or may have been moved.
    </p>
    <div style={{ display: 'flex', gap: '16px', marginTop: '8px', flexWrap: 'wrap', justifyContent: 'center' }}>
      <a
        href="/dashboard"
        style={{ color: 'var(--color-primary)',
        fontFamily: 'var(--font-body)', fontWeight: 'bold' }}
      >
        &#8592; Go to Dashboard
      </a>
      <a
        href="/login"
        style={{ color: 'var(--color-muted)',
        fontFamily: 'var(--font-body)', fontWeight: 'bold' }}
      >
        Sign In
      </a>
    </div>
  </main>
)

const SmartDashboard = () => {
  const { user } = useAuth()
  switch (user?.role) {
    case 'admin': return <Navigate to="/admin/dashboard" replace />
    case 'teacher': return <Navigate to="/teacher/dashboard" replace />
    case 'student': default: return <Navigate to="/student/dashboard" replace />
  }
}

function App() {
  const { isAuthenticated, user } = useAuth()
  const isStudent = user?.role === 'student'
  const [privacyShieldReason, setPrivacyShieldReason] = useState('')
  const shieldTimerRef = useRef(null)

  // Pre-warm Render backend on initial mount
  useEffect(() => {
    wakeUpBackend()
  }, [])

  // Global guard: block right-click, DevTools/Inspect shortcuts, and screenshot deterrents
  useEffect(() => {
    const triggerTempShield = (reason) => {
      setPrivacyShieldReason(reason)
      if (shieldTimerRef.current) clearTimeout(shieldTimerRef.current)
      shieldTimerRef.current = setTimeout(() => {
        setPrivacyShieldReason('')
      }, 3000)
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText('').catch(() => {})
      }
    }

    const handleContextMenu = (e) => {
      e.preventDefault()
    }

    const handleKeyDown = (e) => {
      const key = (e.key || '').toLowerCase()
      const ctrlOrMeta = e.ctrlKey || e.metaKey
      const shiftOrAlt = e.shiftKey || e.altKey

      // F12
      if (key === 'f12' || e.keyCode === 123) {
        e.preventDefault()
        e.stopPropagation()
        return
      }

      // Ctrl+Shift+C / Ctrl+Shift+I / Ctrl+Shift+J / Cmd+Option+I/C/J
      if (ctrlOrMeta && shiftOrAlt && ['c', 'i', 'j', 'k'].includes(key)) {
        e.preventDefault()
        e.stopPropagation()
        return
      }

      // Ctrl+U (View Source), Ctrl+S (Save), Ctrl+P (Print)
      if (ctrlOrMeta && ['u', 's', 'p'].includes(key)) {
        e.preventDefault()
        e.stopPropagation()
        return
      }

      // Screenshot shortcuts for students: PrintScreen, Win+Shift+S, Cmd+Shift+3/4/5
      if (isStudent) {
        const isPrintScreen = key === 'printscreen' || e.keyCode === 44
        const isSnippingTool = (e.metaKey || e.ctrlKey) && e.shiftKey && ['s', '3', '4', '5'].includes(key)
        if (isPrintScreen || isSnippingTool) {
          e.preventDefault()
          e.stopPropagation()
          triggerTempShield('Screen capture is disabled on TutorSpace.')
        }
      }
    }

    const handleKeyUp = (e) => {
      if (!isStudent) return
      const key = (e.key || '').toLowerCase()
      if (key === 'printscreen' || e.keyCode === 44) {
        triggerTempShield('Screen capture is disabled on TutorSpace.')
      }
    }

    const handleWindowBlur = () => {
      if (!isStudent) return
      setPrivacyShieldReason('Window focus lost. Click back into TutorSpace to continue.')
    }

    const handleWindowFocus = () => {
      if (!isStudent) return
      if (!shieldTimerRef.current) {
        setPrivacyShieldReason('')
      }
    }

    const handleVisibilityChange = () => {
      if (!isStudent) return
      if (document.hidden) {
        setPrivacyShieldReason('Window hidden. Return to TutorSpace to continue.')
      } else if (!shieldTimerRef.current) {
        setPrivacyShieldReason('')
      }
    }

    window.addEventListener('contextmenu', handleContextMenu, true)
    window.addEventListener('keydown', handleKeyDown, true)
    window.addEventListener('keyup', handleKeyUp, true)
    window.addEventListener('blur', handleWindowBlur)
    window.addEventListener('focus', handleWindowFocus)
    document.addEventListener('visibilitychange', handleVisibilityChange)

    return () => {
      if (shieldTimerRef.current) clearTimeout(shieldTimerRef.current)
      window.removeEventListener('contextmenu', handleContextMenu, true)
      window.removeEventListener('keydown', handleKeyDown, true)
      window.removeEventListener('keyup', handleKeyUp, true)
      window.removeEventListener('blur', handleWindowBlur)
      window.removeEventListener('focus', handleWindowFocus)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [isStudent])

  return (
    <div className={isStudent ? 'student-protected-root' : undefined}>
      {privacyShieldReason && (
        <div
          className="privacy-shield-overlay"
          role="alert"
          aria-live="assertive"
          onClick={() => setPrivacyShieldReason('')}
        >
          <div className="privacy-shield-card">
            <h2>Protected Content</h2>
            <p>{privacyShieldReason}</p>
          </div>
        </div>
      )}
      <ScrollToTop />
      {/* Idle timeout for every authenticated role */}
      <SessionTimeoutManager />
      <ErrorBoundary>
        <Suspense fallback={<PageLoader />}>
          <Routes>
        <Route path="/login" element={isAuthenticated() ? <Navigate to="/dashboard" replace /> : <Login />} />
        <Route path="/register" element={isAuthenticated() ? <Navigate to="/dashboard" replace /> : <Register />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/verify-email/:token" element={<VerifyEmail />} />
        <Route path="/reset-password/:token" element={<ResetPassword />} />
        <Route path="/dashboard" element={<ProtectedRoute><SmartDashboard /></ProtectedRoute>} />

        {/* SETTINGS - available to all authenticated users */}
        <Route path="/settings" element={<ProtectedRoute><Settings /></ProtectedRoute>} />

        {/* ADMIN */}
        <Route path="/admin/dashboard" element={<ProtectedRoute allowedRoles={['admin']}><AdminDashboard /></ProtectedRoute>} />
        <Route path="/admin/users" element={<ProtectedRoute allowedRoles={['admin']}><AdminUsers /></ProtectedRoute>} />
        <Route path="/admin/classes" element={<ProtectedRoute allowedRoles={['admin']}><AdminClasses /></ProtectedRoute>} />
        <Route path="/admin/classes/new" element={<ProtectedRoute allowedRoles={['admin']}><NewClass /></ProtectedRoute>} />
        <Route path="/admin/classes/:classId" element={<ProtectedRoute allowedRoles={['admin']}><AdminClassDetail /></ProtectedRoute>} />

        {/* TEACHER */}
        <Route path="/teacher/dashboard" element={<ProtectedRoute allowedRoles={['teacher', 'admin']}><TeacherDashboard /></ProtectedRoute>} />
        <Route path="/teacher/classes" element={<ProtectedRoute allowedRoles={['teacher', 'admin']}><TeacherClasses /></ProtectedRoute>} />
        <Route path="/teacher/classes/:classId" element={<ProtectedRoute allowedRoles={['teacher', 'admin']}><TeacherClassDetail /></ProtectedRoute>} />
        <Route path="/teacher/announcements" element={<ProtectedRoute allowedRoles={['teacher', 'admin']}><TeacherAnnouncements /></ProtectedRoute>} />
        <Route path="/teacher/classes/:classId/announcements/new" element={<ProtectedRoute allowedRoles={['teacher', 'admin']}><NewAnnouncement /></ProtectedRoute>} />
        <Route path="/teacher/files" element={<ProtectedRoute allowedRoles={['teacher', 'admin']}><TeacherFiles /></ProtectedRoute>} />
        <Route path="/teacher/quizzes" element={<ProtectedRoute allowedRoles={['teacher', 'admin']}><TeacherQuiz /></ProtectedRoute>} />
        <Route path="/teacher/analytics" element={<ProtectedRoute allowedRoles={['teacher', 'admin']}><TeacherAnalytics /></ProtectedRoute>} />

        {/* STUDENT */}
        <Route path="/student/dashboard" element={<ProtectedRoute allowedRoles={['student', 'teacher', 'admin']}><StudentDashboard /></ProtectedRoute>} />
        <Route path="/student/classes" element={<ProtectedRoute allowedRoles={['student', 'teacher', 'admin']}><StudentClasses /></ProtectedRoute>} />
        <Route path="/student/announcements" element={<ProtectedRoute allowedRoles={['student', 'teacher', 'admin']}><StudentAnnouncements /></ProtectedRoute>} />
        <Route path="/student/announcements/:announcementId" element={<ProtectedRoute allowedRoles={['student', 'teacher', 'admin']}><AnnouncementDetail /></ProtectedRoute>} />
        <Route path="/student/files" element={<ProtectedRoute allowedRoles={['student']}><StudentFiles /></ProtectedRoute>} />
        <Route path="/student/quizzes" element={<ProtectedRoute allowedRoles={['student']}><StudentQuiz /></ProtectedRoute>} />
        <Route path="/student/quizzes/:quizId/take" element={<ProtectedRoute allowedRoles={['student']}><TakeQuiz /></ProtectedRoute>} />
        <Route path="/student/results" element={<ProtectedRoute allowedRoles={['student']}><StudentResults /></ProtectedRoute>} />

        {/* UTILITY */}
        <Route path="/unauthorized" element={<Unauthorized />} />
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </ErrorBoundary>
    </div>
  )
}

export default App