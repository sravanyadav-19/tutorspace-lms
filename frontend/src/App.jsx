import React, { useEffect, useState, useRef } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import { useAuth } from './context/AuthContext'
import ScrollToTop from './components/shared/ScrollToTop'
import ErrorBoundary from './components/shared/ErrorBoundary'

import Login from './pages/Login'
import Register from './pages/Register'
import ForgotPassword from './pages/auth/ForgotPassword/ForgotPassword'
import ResetPassword from './pages/auth/ResetPassword/ResetPassword'
import VerifyEmail from './pages/auth/VerifyEmail/VerifyEmail'
import Settings from './pages/Settings/Settings'

import AdminDashboard from './pages/admin/Dashboard'
import AdminUsers from './pages/admin/Users'
import AdminClasses from './pages/admin/Classes'
import NewClass from './pages/admin/Classes/NewClass'
import AdminClassDetail from './pages/admin/Classes/AdminClassDetail'

import TeacherDashboard from './pages/teacher/Dashboard/TeacherDashboard'
import TeacherClasses from './pages/teacher/Classes/TeacherClasses'
import TeacherClassDetail from './pages/teacher/Classes/TeacherClassDetail'
import TeacherAnnouncements from './pages/teacher/Announcements/TeacherAnnouncements'
import NewAnnouncement from './pages/teacher/Announcements/New/NewAnnouncement'
import TeacherFiles from './pages/teacher/Files/TeacherFiles'
import TeacherQuiz from './pages/teacher/Quiz/TeacherQuiz'
import TeacherAnalytics from './pages/teacher/Analytics/TeacherAnalytics'

import StudentDashboard from './pages/student/Dashboard/StudentDashboard'
import StudentClasses from './pages/student/Classes/StudentClasses'
import StudentAnnouncements from './pages/student/Announcements/StudentAnnouncements'
import AnnouncementDetail from './pages/student/Announcements/Detail/AnnouncementDetail'
import StudentFiles from './pages/student/Files/StudentFiles'
import StudentQuiz from './pages/student/Quiz/StudentQuiz'
import TakeQuiz from './pages/student/Quiz/TakeQuiz'
import StudentResults from './pages/student/Results/StudentResults'

import ProtectedRoute from './components/shared/ProtectedRoute'
import { SessionTimeoutManager } from './components/shared/SessionTimeout'
import './App.css'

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
      </ErrorBoundary>
    </div>
  )
}

export default App