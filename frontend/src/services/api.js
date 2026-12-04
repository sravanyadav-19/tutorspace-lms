import axios from 'axios'

export const API_BASE_URL =
  import.meta.env.VITE_API_URL || 'https://tutorspace-lms.onrender.com/api'

// Fire-and-forget ping to wake Render's free-tier backend as soon as the app loads
export const wakeUpBackend = () => {
  const healthUrl = API_BASE_URL.replace(/\/api\/?$/, '/health')
  fetch(healthUrl, { method: 'GET', mode: 'cors', keepalive: true }).catch(() => {})
}

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: { 'Content-Type': 'application/json' }
})

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('tutorspace_token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status
    const url = String(error.config?.url || '')
    const method = String(error.config?.method || '').toLowerCase()

    // Auth endpoints return 401 for bad credentials / pending accounts.
    // Never hard-redirect those — the page must show the error toast/message.
    const isAuthCredentialRequest =
      method === 'post' &&
      /\/auth\/(login|register|forgot-password|reset-password)/.test(url)

    // Session expired / invalid token while using the app
    if (status === 401 && !isAuthCredentialRequest) {
      const hadToken = !!localStorage.getItem('tutorspace_token')
      if (hadToken) {
        localStorage.removeItem('tutorspace_token')
        localStorage.removeItem('tutorspace_user')
        localStorage.removeItem('tutorspace_last_activity')
        try {
          sessionStorage.setItem('tutorspace_session_reason', 'token_expired')
        } catch { /* ignore */ }
        const path = window.location.pathname || ''
        if (!path.startsWith('/login') && !path.startsWith('/register')) {
          window.location.href = '/login?reason=token_expired'
        }
      }
    }

    return Promise.reject(error)
  }
)

export const authAPI = {
  login: (credentials) => api.post('/auth/login', credentials),
  register: (userData) => api.post('/auth/register', userData),
  verifyOtp: (email, otp) => api.post('/auth/verify-otp', { email, otp }),
  resendOtp: (email) => api.post('/auth/resend-otp', { email }),
  getProfile: () => api.get('/auth/profile'),
  forgotPassword: (email) => api.post('/auth/forgot-password', { email }),
  resetPassword: (token, newPassword) => api.post('/auth/reset-password', { token, newPassword }),
  verifyEmail: (token) => api.get(`/auth/verify-email/${token}`)
}

export const userAPI = {
  getAllUsers: () => api.get('/users'),
  getUserById: (id) => api.get(`/users/${id}`),
  updateUser: (id, data) => api.put(`/users/${id}`, data),
  /** Soft delete. On 409 with related data, call forceDeleteUser. */
  deleteUser: (id) => api.delete(`/users/${id}`),
  /**
   * Admin master delete — cascades enrollments/files/quizzes/etc.
   * Requires confirmEmail matching the target user.
   */
  forceDeleteUser: (id, confirmEmail) =>
    api.delete(`/users/${id}?force=true`, {
      data: { force: true, confirmEmail }
    }),
  createTeacher: (data) => api.post('/users/create-teacher', data)
}

export const classAPI = {
  getAllClasses: () => api.get('/classes'),
  getTeacherClasses: () => api.get('/classes/teacher'),
  getStudentClasses: () => api.get('/classes/student'),
  getClassById: (id) => api.get(`/classes/${id}`),
  createClass: (data) => api.post('/classes', data),
  updateClass: (id, data) => api.put(`/classes/${id}`, data),
  deleteClass: (id) => api.delete(`/classes/${id}`),
  enrollStudent: (classId, userId) => api.post(`/classes/${classId}/enroll/${userId}`),
  enrollStudentsBulk: (classId, payload) => api.post(`/classes/${classId}/enroll-bulk`, payload),
  removeStudent: (classId, userId) => api.delete(`/classes/${classId}/enroll/${userId}`)
}

export const announcementAPI = {
  getClassAnnouncements: (classId) => api.get(`/announcements/class/${classId}`),
  getAnnouncementById: (id) => api.get(`/announcements/${id}`),
  createAnnouncement: (classId, data) => api.post(`/announcements/class/${classId}`, data),
  updateAnnouncement: (id, data) => api.put(`/announcements/${id}`, data),
  deleteAnnouncement: (id) => api.delete(`/announcements/${id}`),
  getAnnouncementComments: (announcementId) => api.get(`/announcements/${announcementId}/comments`),
  addComment: (announcementId, data) => api.post(`/announcements/${announcementId}/comments`, data),
  deleteComment: (commentId) => api.delete(`/announcements/comments/${commentId}`)
}

export const fileAPI = {
  uploadFile: (classId, formData) => api.post(`/files/class/${classId}/upload`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' }
  }),
  getClassFiles: (classId) => api.get(`/files/class/${classId}`),
  getTeacherFiles: () => api.get('/files/teacher'),
  getStudentFiles: () => api.get('/files/student'),
  downloadFile: (fileId) => api.get(`/files/download/${fileId}`, { responseType: 'blob' }),
  viewFile: (fileId) => api.get(`/files/view/${fileId}`, { responseType: 'blob' }),
  deleteFile: (fileId) => api.delete(`/files/${fileId}`)
}

export const quizAPI = {
  createQuiz: (data) => api.post('/quizzes', data),
  getClassQuizzes: (classId) => api.get(`/quizzes/class/${classId}`),
  getQuizById: (quizId) => api.get(`/quizzes/${quizId}`),
  togglePublish: (quizId) => api.patch(`/quizzes/${quizId}/publish`),
  deleteQuiz: (quizId) => api.delete(`/quizzes/${quizId}`),
  getSubmissions: (quizId) => api.get(`/quizzes/${quizId}/submissions`),
  releaseResults: (quizId) => api.patch(`/quizzes/${quizId}/release`),
  getStudentQuizzes: () => api.get('/quizzes/student/all'),
  getStudentResults: () => api.get('/quizzes/student/results'),
  getQuizForStudent: (quizId) => api.get(`/quizzes/student/${quizId}/take`),
  submitQuiz: (quizId, data) => api.post(`/quizzes/student/${quizId}/submit`, data)
}

export default api