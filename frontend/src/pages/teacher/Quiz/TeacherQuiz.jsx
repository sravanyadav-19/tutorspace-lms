import React, { useState, useEffect, useRef } from 'react'
import { BookOpen, PlusCircle, Pencil, Trash2, Play, Pause, BarChart3, ClipboardList, Clock, AlertCircle, X, CheckCircle, Hourglass, ExternalLink, Copy, ChevronUp, ChevronDown, Eye, FileUp, RotateCcw } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import DashboardLayout from '../../../components/layout/DashboardLayout'
import Button from '../../../components/shared/Button'
import ConfirmModal from '../../../components/shared/ConfirmModal'
import { classAPI, quizAPI } from '../../../services/api'
import styles from './TeacherQuiz.module.css'
import { SkeletonGrid, SkeletonCard } from '../../../components/shared/Skeleton/Skeleton'
import { useToast } from '../../../context/ToastContext'
import { validateField } from '../../../utils/validation'
import EmptyState from '../../../components/shared/EmptyState'

const TeacherQuiz = () => {
  const toast = useToast()
  const navigate = useNavigate()
  const titleInputRef = useRef(null)

  const [classes, setClasses] = useState([])
  const [selectedClass, setSelectedClass] = useState(null)
  const [quizzes, setQuizzes] = useState([])
  const [loading, setLoading] = useState(true)
  const [quizzesLoading, setQuizzesLoading] = useState(false)
  const [error, setError] = useState('')
  const [showCreateForm, setShowCreateForm] = useState(false)

  const [quizTitle, setQuizTitle] = useState('')
  const [quizDescription, setQuizDescription] = useState('')
  const [timeLimit, setTimeLimit] = useState('')
  const [questions, setQuestions] = useState([{ questionText: '', questionType: 'multiple_choice', options: ['', '', '', ''], correctAnswer: '', points: 1 }])
  const [creating, setCreating] = useState(false)
  const [quizErrors, setQuizErrors] = useState({})
  const [quizTouched, setQuizTouched] = useState({})
  const [quizFormValid, setQuizFormValid] = useState(false)

  const [deleteModal, setDeleteModal] = useState({ open: false, quizId: null, title: '' })
  const [releaseModal, setReleaseModal] = useState({ open: false, quizId: null, title: '' })
  const [deleting, setDeleting] = useState(null)
  const [releasing, setReleasing] = useState(null)

  // Quiz Builder productivity states
  const [collapsedQuestions, setCollapsedQuestions] = useState({})
  const [previewMode, setPreviewMode] = useState(false)
  const [showBulkImport, setShowBulkImport] = useState(false)
  const [bulkText, setBulkText] = useState('')
  const [draftSavedAt, setDraftSavedAt] = useState(null)

  const draftKey = selectedClass?.id ? `tutorspace_quiz_draft_${selectedClass.id}` : null

  // Restore draft when opening builder for a class
  useEffect(() => {
    if (!showCreateForm || !draftKey) return
    try {
      const raw = localStorage.getItem(draftKey)
      if (!raw) return
      const saved = JSON.parse(raw)
      if (saved && (saved.quizTitle || (Array.isArray(saved.questions) && saved.questions.some(q => q.questionText)))) {
        setQuizTitle(saved.quizTitle || '')
        setQuizDescription(saved.quizDescription || '')
        setTimeLimit(saved.timeLimit || '')
        if (Array.isArray(saved.questions) && saved.questions.length > 0) {
          setQuestions(saved.questions)
        }
        setDraftSavedAt(saved.savedAt || null)
      }
    } catch { /* ignore corrupted draft */ }
  }, [showCreateForm, draftKey])

  // Auto-save draft while editing
  useEffect(() => {
    if (!showCreateForm || !draftKey) return
    const hasContent =
      quizTitle.trim() ||
      quizDescription.trim() ||
      (questions || []).some(q => q?.questionText?.trim() || (q?.options || []).some(o => o?.trim()))
    if (!hasContent) return
    const timer = setTimeout(() => {
      try {
        const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        localStorage.setItem(
          draftKey,
          JSON.stringify({ quizTitle, quizDescription, timeLimit, questions, savedAt: now })
        )
        setDraftSavedAt(now)
      } catch { /* ignore quota */ }
    }, 500)
    return () => clearTimeout(timer)
  }, [showCreateForm, draftKey, quizTitle, quizDescription, timeLimit, questions])

  useEffect(() => { fetchClasses() }, [])
  useEffect(() => { if (selectedClass?.id) fetchQuizzes(selectedClass.id) }, [selectedClass])

  useEffect(() => {
    if (showCreateForm && titleInputRef.current) {
      setTimeout(() => titleInputRef.current?.focus(), 100)
    }
  }, [showCreateForm])

  useEffect(() => {
    const errors = {}; let valid = true
    const titleErr = validateField('quizTitle', quizTitle)
    if (titleErr) { errors.title = titleErr; valid = false }
    const questionErrors = []
    ;(questions || []).forEach((q) => {
      const qErrors = {}
      const textErr = validateField('questionText', q?.questionText)
      const ansErr = validateField('correctAnswer', q?.correctAnswer)
      if (textErr) { qErrors.questionText = textErr; valid = false }
      if (ansErr) { qErrors.correctAnswer = ansErr; valid = false }
      const opts = Array.isArray(q?.options) ? q.options : []
      const filledOptions = opts.filter((o) => typeof o === 'string' && o.trim() !== '')
      if (filledOptions.length < 2) { qErrors.options = 'At least 2 options required'; valid = false }
      questionErrors.push(qErrors)
    })
    if (questionErrors.some((e) => Object.keys(e).length > 0)) errors.questions = questionErrors
    setQuizErrors(errors); setQuizFormValid(valid)
  }, [quizTitle, questions])

  const fetchClasses = async () => {
    try {
      setLoading(true)
      const res = await classAPI.getTeacherClasses()
      const tc = res?.data?.data?.classes || []
      setClasses(tc)
      if (tc.length > 0) setSelectedClass(tc[0])
    } catch (err) {
      setError('Failed to load classes')
    } finally {
      setLoading(false)
    }
  }

  const fetchQuizzes = async (classId) => {
    try {
      setQuizzesLoading(true)
      const res = await quizAPI.getClassQuizzes(classId)
      setQuizzes(res?.data?.data?.quizzes || [])
    } catch (err) {
      setQuizzes([])
    } finally {
      setQuizzesLoading(false)
    }
  }

  const addQuestion = () => setQuestions(prev => [...(prev || []), { questionText: '', questionType: 'multiple_choice', options: ['', '', '', ''], correctAnswer: '', points: 1 }])
  const removeQuestion = (index) => { if ((questions || []).length <= 1) return; setQuestions(prev => (prev || []).filter((_, i) => i !== index)) }
  const duplicateQuestion = (index) => {
    setQuestions(prev => {
      const list = [...(prev || [])]
      const copy = { ...list[index], options: [...(list[index]?.options || ['', '', '', ''])] }
      list.splice(index + 1, 0, copy)
      return list
    })
  }
  const moveQuestion = (index, direction) => {
    setQuestions(prev => {
      const list = [...(prev || [])]
      const target = index + direction
      if (target < 0 || target >= list.length) return list
      ;[list[index], list[target]] = [list[target], list[index]]
      return list
    })
  }
  const updateQuestion = (index, field, value) => setQuestions(prev => (prev || []).map((q, i) => (i === index ? { ...q, [field]: value } : q)))
  const updateOption = (qIndex, optIndex, value) => {
    setQuestions(prev => (prev || []).map((q, i) => {
      if (i !== qIndex) return q
      const newOptions = Array.isArray(q.options) ? [...q.options] : ['', '', '', '']
      const oldVal = newOptions[optIndex]
      newOptions[optIndex] = value
      const nextCorrect = q.correctAnswer && q.correctAnswer === oldVal ? value : q.correctAnswer
      return { ...q, options: newOptions, correctAnswer: nextCorrect }
    }))
  }
  const addOption = (qIndex) => {
    setQuestions(prev => (prev || []).map((q, i) => {
      if (i !== qIndex) return q
      const opts = Array.isArray(q.options) ? [...q.options] : ['', '']
      if (opts.length >= 6) return q
      return { ...q, options: [...opts, ''] }
    }))
  }
  const removeOption = (qIndex, optIndex) => {
    setQuestions(prev => (prev || []).map((q, i) => {
      if (i !== qIndex) return q
      const opts = Array.isArray(q.options) ? [...q.options] : ['', '']
      if (opts.length <= 2) return q
      const removed = opts[optIndex]
      const nextOpts = opts.filter((_, idx) => idx !== optIndex)
      return { ...q, options: nextOpts, correctAnswer: q.correctAnswer === removed ? '' : q.correctAnswer }
    }))
  }
  const isTrueFalseQuestion = (q) =>
    Array.isArray(q?.options) &&
    q.options.length === 2 &&
    q.options[0] === 'True' &&
    q.options[1] === 'False'

  const applyTrueFalsePreset = (qIndex) => {
    setQuestions(prev => (prev || []).map((q, i) => {
      if (i !== qIndex) return q
      if (isTrueFalseQuestion(q)) {
        // Revert back to previous options (or 4 blank MCQ options)
        const restoredOpts =
          Array.isArray(q._prevOptions) && q._prevOptions.length >= 2
            ? [...q._prevOptions]
            : ['', '', '', '']
        return {
          ...q,
          options: restoredOpts,
          correctAnswer: q._prevCorrectAnswer || '',
          _prevOptions: undefined,
          _prevCorrectAnswer: undefined
        }
      }
      return {
        ...q,
        _prevOptions: Array.isArray(q.options) ? [...q.options] : ['', '', '', ''],
        _prevCorrectAnswer: q.correctAnswer || '',
        options: ['True', 'False'],
        correctAnswer: 'True'
      }
    }))
  }
  const toggleCollapseQuestion = (qIndex) => {
    setCollapsedQuestions(prev => ({ ...prev, [qIndex]: !prev[qIndex] }))
  }
  const setAllCollapsed = (collapsed) => {
    const next = {}
    ;(questions || []).forEach((_, idx) => { next[idx] = collapsed })
    setCollapsedQuestions(next)
  }
  const discardDraft = () => {
    if (draftKey) localStorage.removeItem(draftKey)
    setQuizTitle(''); setQuizDescription(''); setTimeLimit('')
    setQuestions([{ questionText: '', questionType: 'multiple_choice', options: ['', '', '', ''], correctAnswer: '', points: 1 }])
    setQuizTouched({}); setCollapsedQuestions({}); setDraftSavedAt(null); setPreviewMode(false)
    toast.info('Draft cleared')
  }
  const handleBulkImport = () => {
    const lines = bulkText
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      .split('\n')
      .map(l => l.trim())
      .filter(Boolean)

    const parsed = []
    let current = null

    const finalizeCurrent = () => {
      if (!current) return
      if (current.qText && current.opts.length >= 2) {
        let correctAnswer = ''
        const ans = current.answerRaw
        if (/^[A-Fa-f]$/.test(ans)) {
          const idx = ans.toUpperCase().charCodeAt(0) - 65
          correctAnswer = current.opts[idx] || ''
        } else if (ans) {
          correctAnswer =
            current.opts.find(o => o.toLowerCase() === ans.toLowerCase()) || ans
        }
        parsed.push({
          questionText: current.qText,
          questionType: 'multiple_choice',
          options: current.opts.slice(0, 6),
          correctAnswer,
          points: 1
        })
      }
      current = null
    }

    lines.forEach((line) => {
      if (/^(?:answer|ans|correct)\s*[:\-]/i.test(line)) {
        if (current) {
          current.answerRaw = line.replace(/^(?:answer|ans|correct)\s*[:\-]\s*/i, '').trim()
          finalizeCurrent()
        }
      } else if (/^[A-Fa-f][\)\.\:\-]\s+/.test(line)) {
        if (current) {
          current.opts.push(line.replace(/^[A-Fa-f][\)\.\:\-]\s+/, '').trim())
        }
      } else {
        // New question line (even if there was no blank line or no Answer line)
        if (current && current.opts.length >= 2) {
          finalizeCurrent()
        }
        const cleanedQ = line.replace(/^(?:Q\d*[\.\)\:\-]?|\d+[\.\)])\s*/i, '').trim()
        if (!current) {
          current = { qText: cleanedQ, opts: [], answerRaw: '' }
        } else {
          current.qText = `${current.qText} ${cleanedQ}`.trim()
        }
      }
    })
    finalizeCurrent()

    if (parsed.length === 0) {
      toast.error('Could not parse questions. Use format: Question, A) Option, B) Option, Answer: B.')
      return
    }
    setQuestions(prev => {
      const isInitialEmpty = prev.length === 1 && !prev[0].questionText.trim() && prev[0].options.every(o => !o.trim())
      return isInitialEmpty ? parsed : [...prev, ...parsed]
    })
    setBulkText('')
    setShowBulkImport(false)
    toast.success(`Imported ${parsed.length} question${parsed.length === 1 ? '' : 's'}!`)
  }

  const totalBuilderPoints = (questions || []).reduce((sum, q) => sum + (parseInt(q?.points, 10) || 1), 0)
  const incompleteQuestionCount = (questions || []).filter((q) => {
    const filledOpts = (q?.options || []).filter(o => typeof o === 'string' && o.trim() !== '')
    return !q?.questionText?.trim() || !q?.correctAnswer?.trim() || filledOpts.length < 2
  }).length

  const getQuestionError = (qIndex, field) => { if (!quizTouched.questions?.[qIndex]?.[field]) return ''; return quizErrors.questions?.[qIndex]?.[field] || '' }
  const touchQuestionField = (qIndex, field) => setQuizTouched(prev => { const qs = prev.questions ? [...prev.questions] : []; if (!qs[qIndex]) qs[qIndex] = {}; qs[qIndex] = { ...qs[qIndex], [field]: true }; return { ...prev, questions: qs } })
  const touchQuizField = (field) => setQuizTouched(prev => ({ ...prev, [field]: true }))

  const handleCreateQuiz = async () => {
    const touchedQuestions = (questions || []).map(() => ({ questionText: true, correctAnswer: true, options: true }))
    setQuizTouched({ title: true, questions: touchedQuestions })
    if (!quizFormValid || !selectedClass?.id) return
    setCreating(true); setError('')
    try {
      const quizData = {
        title: quizTitle,
        description: quizDescription,
        classId: selectedClass.id,
        timeLimit: timeLimit ? parseInt(timeLimit) : null,
        questions: (questions || []).map((q) => ({
          questionText: q?.questionText || '',
          questionType: q?.questionType || 'multiple_choice',
          options: (Array.isArray(q?.options) ? q.options : []).filter((o) => typeof o === 'string' && o.trim() !== ''),
          correctAnswer: q?.correctAnswer || '',
          points: parseInt(q?.points) || 1
        }))
      }
      const res = await quizAPI.createQuiz(quizData)
      const createdQuiz = res?.data?.data?.quiz
      if (createdQuiz) {
        setQuizzes(prev => [createdQuiz, ...(prev || [])])
      }
      toast.success('Quiz created successfully!')
      if (draftKey) localStorage.removeItem(draftKey)
      setDraftSavedAt(null); setPreviewMode(false); setCollapsedQuestions({})
      setShowCreateForm(false); setQuizTitle(''); setQuizDescription(''); setTimeLimit('')
      setQuestions([{ questionText: '', questionType: 'multiple_choice', options: ['', '', '', ''], correctAnswer: '', points: 1 }]); setQuizTouched({})
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to create quiz')
    } finally {
      setCreating(false)
    }
  }

  const handleTogglePublish = async (quizId, isPublished) => {
    try {
      await quizAPI.togglePublish(quizId)
      setQuizzes(prev => (prev || []).map((q) => q.id === quizId ? { ...q, isPublished: !isPublished } : q))
      toast.success(isPublished ? 'Quiz saved to draft' : 'Quiz published to students!')
    } catch (err) {
      toast.error('Failed to update quiz status')
    }
  }

  const promptDelete = (quizId, title) => setDeleteModal({ open: true, quizId, title })
  const promptRelease = (quizId, title) => setReleaseModal({ open: true, quizId, title })

  const handleDeleteQuiz = async () => {
    const { quizId } = deleteModal; if (!quizId) return
    setDeleting(quizId)
    try {
      await quizAPI.deleteQuiz(quizId)
      setQuizzes(prev => (prev || []).filter((q) => q.id !== quizId))
      toast.success('Quiz deleted successfully')
    } catch (err) {
      toast.error('Failed to delete quiz')
    } finally {
      setDeleting(null)
      setDeleteModal({ open: false, quizId: null, title: '' })
    }
  }

  const handleReleaseResults = async () => {
    const { quizId } = releaseModal
    if (!quizId) return
    setReleasing(quizId)
    try {
      const res = await quizAPI.releaseResults(quizId)
      const msg = res?.data?.message || 'Results & grades released to students!'
      toast.success(msg)
      // Reflect release state immediately on cards
      setQuizzes((prev) =>
        (prev || []).map((q) => {
          if (q.id !== quizId) return q
          const count = q.submissionCount ?? q._count?.submissions ?? 0
          return {
            ...q,
            allReleased: count > 0,
            hasUnreleased: false,
            releasedCount: count
          }
        })
      )
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to release results')
    } finally {
      setReleasing(null)
      setReleaseModal({ open: false, quizId: null, title: '' })
    }
  }

  const formatDate = (dateString) =>
    new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    })

  /** Draft | Published | Needs release | Grades released */
  const getLifecycle = (quiz) => {
    const subs = quiz.submissionCount ?? quiz._count?.submissions ?? 0
    if (!quiz.isPublished) {
      return { key: 'draft', label: 'Draft', Icon: Pause }
    }
    if (subs === 0) {
      return { key: 'published', label: 'Published', Icon: Play }
    }
    if (quiz.allReleased) {
      return { key: 'released', label: 'Grades released', Icon: CheckCircle }
    }
    return {
      key: 'needs_release',
      label: 'Needs grade release',
      Icon: Hourglass
    }
  }

  return (
    <DashboardLayout userRole="teacher">
      <div className={styles.quizPage}>
        {/* Page Header */}
        <div className={styles.pageHeader}>
          <div>
            <h1 className={styles.pageTitle}>
              <ClipboardList size={22} style={{ marginRight: '8px', verticalAlign: 'middle' }} />
              Quizzes & Assessments
            </h1>
            <p className={styles.pageSubtitle}>Build assessments, configure time limits, publish quizzes, and release scores</p>
          </div>
          <div className={styles.headerActions}>
            <Button variant="primary" onClick={() => setShowCreateForm(!showCreateForm)}>
              {showCreateForm ? <><X size={16} style={{ marginRight: '6px' }} /> Cancel</> : <><PlusCircle size={16} style={{ marginRight: '6px' }} /> Create Quiz</>}
            </Button>
          </div>
        </div>

        {error && <div className={styles.errorBanner} role="alert"><AlertCircle size={16} style={{ marginRight: '6px' }} /> {error}</div>}

        {loading ? <SkeletonCard /> : (classes || []).length === 0 ? (
          <EmptyState
            icon="classes"
            title="No Classes Assigned"
            message="You need to be assigned to a class before creating quizzes."
          />
        ) : (
          <div className={styles.contentLayout}>
            {/* Class Sidebar Selector */}
            <div className={styles.classSidebar}>
              <h3 className={styles.sidebarTitle}>Your Classes</h3>
              <div className={styles.classList}>
                {(classes || []).map(cls => (
                  <button
                    key={cls.id}
                    className={`${styles.classItem} ${selectedClass?.id === cls.id ? styles.classItemActive : ''}`}
                    onClick={() => { setSelectedClass(cls); setShowCreateForm(false) }}
                  >
                    <BookOpen size={16} />
                    <div className={styles.classItemInfo}>
                      <p className={styles.classItemName}>{cls.name}</p>
                      <p className={styles.classItemSubject}>{cls.subject}</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Main Quiz List & Creator Area */}
            <div className={styles.mainContent}>
              {showCreateForm && (
                <div className={styles.createForm}>
                  <div className={styles.builderStickyBar}>
                    <div className={styles.builderStats}>
                      <span className={styles.builderStatChip}>{(questions || []).length} Qs</span>
                      <span className={styles.builderStatChip}>{totalBuilderPoints} pts</span>
                      {incompleteQuestionCount > 0 && (
                        <span className={styles.builderWarnChip}>{incompleteQuestionCount} incomplete</span>
                      )}
                      {draftSavedAt && (
                        <span className={styles.builderDraftChip}>Draft saved {draftSavedAt}</span>
                      )}
                    </div>
                    <div className={styles.builderToolbar}>
                      <button
                        type="button"
                        className={styles.toolbarBtn}
                        onClick={() => setShowBulkImport(v => !v)}
                      >
                        <FileUp size={14} /> Bulk Paste
                      </button>
                      <button
                        type="button"
                        className={`${styles.toolbarBtn} ${previewMode ? styles.toolbarBtnActive : ''}`}
                        onClick={() => setPreviewMode(v => !v)}
                      >
                        <Eye size={14} /> {previewMode ? 'Edit' : 'Preview'}
                      </button>
                      <button
                        type="button"
                        className={styles.toolbarBtn}
                        onClick={() => setAllCollapsed(Object.values(collapsedQuestions).filter(Boolean).length < (questions || []).length)}
                      >
                        {Object.values(collapsedQuestions).filter(Boolean).length < (questions || []).length ? 'Collapse All' : 'Expand All'}
                      </button>
                      {draftSavedAt && (
                        <button type="button" className={styles.toolbarBtn} onClick={discardDraft} title="Discard saved draft">
                          <RotateCcw size={14} /> Discard
                        </button>
                      )}
                    </div>
                  </div>

                  <h2 className={styles.formTitle}>
                    <Pencil size={18} style={{ marginRight: '6px' }} />
                    New Quiz Builder for {selectedClass?.name}
                  </h2>

                  {showBulkImport && (
                    <div className={styles.bulkImportBox}>
                      <p className={styles.bulkImportHint}>
                        Paste multiple questions separated by a blank line (format: Question, A) Option, B) Option..., Answer: B).
                      </p>
                      <textarea
                        className={styles.formTextarea}
                        rows={6}
                        placeholder={'1. What is the time complexity of binary search?\nA) O(n)\nB) O(log n)\nC) O(n^2)\nD) O(1)\nAnswer: B'}
                        value={bulkText}
                        onChange={(e) => setBulkText(e.target.value)}
                      />
                      <div className={styles.bulkImportActions}>
                        <Button variant="primary" size="sm" type="button" onClick={handleBulkImport} disabled={!bulkText.trim()}>
                          Parse &amp; Add Questions
                        </Button>
                        <Button variant="secondary" size="sm" type="button" onClick={() => setShowBulkImport(false)}>
                          Close
                        </Button>
                      </div>
                    </div>
                  )}

                  {previewMode ? (
                    <div className={styles.studentPreview}>
                      <div className={styles.previewHeader}>
                        <span className={styles.previewBadge}>Student Preview</span>
                        <h3 className={styles.previewTitle}>{quizTitle || 'Untitled Quiz'}</h3>
                        {quizDescription && <p className={styles.previewDesc}>{quizDescription}</p>}
                        <p className={styles.previewMeta}>
                          {(questions || []).length} questions • {totalBuilderPoints} total points
                          {timeLimit ? ` • ${timeLimit} min limit` : ' • No time limit'}
                        </p>
                      </div>
                      <div className={styles.previewList}>
                        {(questions || []).map((q, idx) => (
                          <div key={idx} className={styles.previewCard}>
                            <div className={styles.previewQHead}>
                              <span>Question {idx + 1}</span>
                              <span>{q?.points || 1} pt(s)</span>
                            </div>
                            <p className={styles.previewQText}>{q?.questionText || '(No question text yet)'}</p>
                            <div className={styles.previewOptions}>
                              {(q?.options || []).filter(o => o?.trim()).map((opt, oi) => (
                                <div
                                  key={oi}
                                  className={`${styles.previewOption} ${q?.correctAnswer === opt ? styles.previewOptionCorrect : ''}`}
                                >
                                  <span>{String.fromCharCode(65 + oi)}.</span> {opt}
                                </div>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className={styles.formSection}>
                        <h3 className={styles.formSectionTitle}>1. Quiz Details</h3>
                        <div className={styles.formGroup}>
                          <label className={styles.formLabel}>Quiz Title *</label>
                          <input
                            ref={titleInputRef}
                            type="text"
                            className={`${styles.formInput} ${quizTouched.title && quizErrors.title ? styles.inputError : ''}`}
                            placeholder="e.g. Midterm Examination, Chapter 3 Quiz..."
                            value={quizTitle}
                            onChange={(e) => setQuizTitle(e.target.value)}
                            onBlur={() => touchQuizField('title')}
                          />
                          {quizTouched.title && quizErrors.title && <span className={styles.inlineError} role="alert">{quizErrors.title}</span>}
                        </div>

                        <div className={styles.formGroup}>
                          <label className={styles.formLabel}>Instructions / Description (Optional)</label>
                          <textarea
                            className={styles.formTextarea}
                            placeholder="Instructions for students taking this quiz..."
                            value={quizDescription}
                            onChange={(e) => setQuizDescription(e.target.value)}
                            rows={3}
                          />
                        </div>

                        <div className={styles.formGroup}>
                          <label className={styles.formLabel}>
                            <Clock size={14} style={{ marginRight: '4px' }} />
                            Time Limit (minutes, leave empty for untimed)
                          </label>
                          <input
                            type="number"
                            className={styles.formInput}
                            placeholder="e.g. 15"
                            value={timeLimit}
                            onChange={(e) => setTimeLimit(e.target.value)}
                            min="1"
                            max="300"
                            style={{ maxWidth: '200px' }}
                          />
                        </div>
                      </div>

                      <div className={styles.formSection}>
                        <div className={styles.questionsHeader}>
                          <h3 className={styles.formSectionTitle}>2. Questions ({(questions || []).length})</h3>
                          <button className={styles.addQuestionBtn} onClick={addQuestion} type="button">
                            <PlusCircle size={14} style={{ marginRight: '4px' }} /> Add Question
                          </button>
                        </div>

                        <div className={styles.questionsList}>
                          {(questions || []).map((q, qIndex) => {
                            const isCollapsed = Boolean(collapsedQuestions[qIndex])
                            const opts = Array.isArray(q?.options) ? q.options : ['', '']
                            const isIncomplete = !q?.questionText?.trim() || !q?.correctAnswer?.trim() || opts.filter(o => o?.trim()).length < 2

                            return (
                              <div key={qIndex} className={styles.questionCard}>
                                <div className={styles.questionHeader}>
                                  <button
                                    type="button"
                                    className={styles.questionCollapseBtn}
                                    onClick={() => toggleCollapseQuestion(qIndex)}
                                  >
                                    {isCollapsed ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
                                    <span className={styles.questionNumber}>Question {qIndex + 1}</span>
                                    {isIncomplete && <span className={styles.incompleteDot} title="Incomplete question" />}
                                    {isCollapsed && q?.questionText && (
                                      <span className={styles.collapsedPreview}>{q.questionText.slice(0, 60)}</span>
                                    )}
                                  </button>

                                  <div className={styles.questionControls}>
                                    <button
                                      type="button"
                                      className={`${styles.iconActionBtn} ${isTrueFalseQuestion(q) ? styles.toolbarBtnActive : ''}`}
                                      onClick={() => applyTrueFalsePreset(qIndex)}
                                      title={isTrueFalseQuestion(q) ? 'Revert back to MCQ options' : 'Switch to True/False options'}
                                    >
                                      {isTrueFalseQuestion(q) ? 'MCQ' : 'T/F'}
                                    </button>
                                    <button type="button" className={styles.iconActionBtn} onClick={() => moveQuestion(qIndex, -1)} disabled={qIndex === 0} title="Move up" aria-label="Move question up">
                                      <ChevronUp size={14} />
                                    </button>
                                    <button type="button" className={styles.iconActionBtn} onClick={() => moveQuestion(qIndex, 1)} disabled={qIndex === (questions || []).length - 1} title="Move down" aria-label="Move question down">
                                      <ChevronDown size={14} />
                                    </button>
                                    <button type="button" className={styles.iconActionBtn} onClick={() => duplicateQuestion(qIndex)} title="Duplicate question" aria-label="Duplicate question">
                                      <Copy size={14} />
                                    </button>
                                    <input
                                      type="number"
                                      className={styles.pointsInput}
                                      value={q?.points || 1}
                                      onChange={(e) => updateQuestion(qIndex, 'points', e.target.value)}
                                      min="1"
                                      max="100"
                                    />
                                    <span className={styles.pointsLabel}>pt(s)</span>
                                    {(questions || []).length > 1 && (
                                      <button className={styles.removeQuestionBtn} onClick={() => removeQuestion(qIndex)} type="button" aria-label="Delete question">
                                        <X size={14} />
                                      </button>
                                    )}
                                  </div>
                                </div>

                                {!isCollapsed && (
                                  <>
                                    <div className={styles.formGroup}>
                                      <label className={styles.formLabel}>Question Text *</label>
                                      <textarea
                                        className={`${styles.formTextarea} ${getQuestionError(qIndex, 'questionText') ? styles.inputError : ''}`}
                                        placeholder="Enter question prompt here..."
                                        value={q?.questionText || ''}
                                        onChange={(e) => updateQuestion(qIndex, 'questionText', e.target.value)}
                                        onBlur={() => touchQuestionField(qIndex, 'questionText')}
                                        rows={2}
                                      />
                                      {getQuestionError(qIndex, 'questionText') && <span className={styles.inlineError} role="alert">{getQuestionError(qIndex, 'questionText')}</span>}
                                    </div>

                                    <div className={styles.formGroup}>
                                      <div className={styles.optionsHeaderRow}>
                                        <label className={styles.formLabel}>Options (click the circle to mark the correct answer) *</label>
                                        {opts.length < 6 && (
                                          <button type="button" className={styles.addOptionBtn} onClick={() => addOption(qIndex)}>
                                            + Add Option
                                          </button>
                                        )}
                                      </div>
                                      <div className={styles.optionsList}>
                                        {opts.map((opt, optIndex) => {
                                          const isCorrect = Boolean(opt?.trim() && q?.correctAnswer === opt)
                                          return (
                                            <div key={optIndex} className={`${styles.optionRow} ${isCorrect ? styles.optionRowCorrect : ''}`}>
                                              <input
                                                type="radio"
                                                name={`correct-${qIndex}`}
                                                className={styles.correctRadio}
                                                checked={isCorrect}
                                                disabled={!opt?.trim()}
                                                onChange={() => {
                                                  updateQuestion(qIndex, 'correctAnswer', opt)
                                                  touchQuestionField(qIndex, 'correctAnswer')
                                                }}
                                                title={opt?.trim() ? 'Mark as correct answer' : 'Type option text first'}
                                                aria-label={`Mark option ${String.fromCharCode(65 + optIndex)} as correct`}
                                              />
                                              <span className={styles.optionLabel}>{String.fromCharCode(65 + optIndex)}.</span>
                                              <input
                                                type="text"
                                                className={styles.optionInput}
                                                placeholder={`Option ${String.fromCharCode(65 + optIndex)}`}
                                                value={opt || ''}
                                                onChange={(e) => updateOption(qIndex, optIndex, e.target.value)}
                                              />
                                              {opts.length > 2 && (
                                                <button
                                                  type="button"
                                                  className={styles.removeOptionBtn}
                                                  onClick={() => removeOption(qIndex, optIndex)}
                                                  aria-label={`Remove option ${String.fromCharCode(65 + optIndex)}`}
                                                >
                                                  <X size={14} />
                                                </button>
                                              )}
                                            </div>
                                          )
                                        })}
                                      </div>
                                      {getQuestionError(qIndex, 'options') && <span className={styles.inlineError} role="alert">{getQuestionError(qIndex, 'options')}</span>}
                                      {getQuestionError(qIndex, 'correctAnswer') && <span className={styles.inlineError} role="alert">{getQuestionError(qIndex, 'correctAnswer')}</span>}
                                    </div>
                                  </>
                                )}
                              </div>
                            )
                          })}
                        </div>
                      </div>
                    </>
                  )}

                  <div className={styles.formActions}>
                    <Button variant="secondary" onClick={() => setShowCreateForm(false)} type="button">Cancel</Button>
                    <Button variant="primary" onClick={handleCreateQuiz} loading={creating} disabled={creating || !quizFormValid} type="button">
                      {creating ? 'Saving Quiz...' : <><CheckCircle size={14} style={{ marginRight: '4px' }} /> Save Quiz</>}
                    </Button>
                  </div>
                </div>
              )}

              <div className={styles.quizzesList}>
                <div className={styles.quizzesHeader}>
                  <h2 className={styles.sectionTitle}>
                    <ClipboardList size={18} style={{ marginRight: '6px' }} /> {selectedClass?.name} Quizzes
                  </h2>
                  <span className={styles.quizCount}>{(quizzes || []).length} quizzes</span>
                </div>

                {quizzesLoading ? <SkeletonGrid count={3} type="card" /> : (quizzes || []).length === 0 ? (
                  <EmptyState
                    icon="quizzes"
                    title="No Quizzes Created Yet"
                    message='Click "Create Quiz" above to add your first quiz.'
                    size="sm"
                  />
                ) : (
                  <div className={styles.quizCards}>
                    {(quizzes || []).map((quiz) => {
                      const life = getLifecycle(quiz)
                      const LifeIcon = life.Icon
                      const subs =
                        quiz.submissionCount ?? quiz._count?.submissions ?? 0
                      const qCount =
                        quiz._count?.questions || quiz.questions?.length || 0
                      const canRelease =
                        quiz.isPublished &&
                        subs > 0 &&
                        !quiz.allReleased
                      const alreadyReleased = quiz.allReleased && subs > 0

                      return (
                        <div key={quiz.id} className={styles.quizCard}>
                          <div className={styles.quizInfo}>
                            <div className={styles.quizTitleRow}>
                              <h3 className={styles.quizTitle}>{quiz.title}</h3>
                              <span
                                className={`${styles.lifecycleBadge} ${
                                  styles[`life-${life.key}`] || ''
                                }`}
                              >
                                <LifeIcon size={11} aria-hidden="true" />
                                {life.label}
                              </span>
                            </div>

                            <div className={styles.quizMeta}>
                              <span>
                                <ClipboardList size={12} /> {qCount} questions
                              </span>
                              <span>•</span>
                              <span>
                                <BarChart3 size={12} /> {subs} submission
                                {subs === 1 ? '' : 's'}
                              </span>
                              {quiz.timeLimit ? (
                                <>
                                  <span>•</span>
                                  <span>
                                    <Clock size={12} /> {quiz.timeLimit} min
                                  </span>
                                </>
                              ) : null}
                              <span>•</span>
                              <span>{formatDate(quiz.createdAt)}</span>
                            </div>

                            {canRelease && (
                              <p className={styles.releaseHint}>
                                <Hourglass size={12} aria-hidden="true" />
                                {subs} student{subs === 1 ? '' : 's'} waiting for
                                grades — release when ready.
                              </p>
                            )}
                            {alreadyReleased && (
                              <p className={styles.releasedHint}>
                                <CheckCircle size={12} aria-hidden="true" />
                                Students can view scores and answer breakdowns.
                              </p>
                            )}
                          </div>

                          <div className={styles.quizActions}>
                            <button
                              type="button"
                              className={`${styles.actionBtn} ${
                                quiz.isPublished
                                  ? styles.unpublishBtn
                                  : styles.publishBtn
                              }`}
                              onClick={() =>
                                handleTogglePublish(quiz.id, quiz.isPublished)
                              }
                            >
                              {quiz.isPublished ? (
                                <>
                                  <Pause size={14} style={{ marginRight: '4px' }} />
                                  Unpublish
                                </>
                              ) : (
                                <>
                                  <Play size={14} style={{ marginRight: '4px' }} />
                                  Publish
                                </>
                              )}
                            </button>

                            {canRelease ? (
                              <button
                                type="button"
                                className={`${styles.actionBtn} ${styles.resultsBtn}`}
                                onClick={() =>
                                  promptRelease(quiz.id, quiz.title)
                                }
                                disabled={releasing === quiz.id}
                              >
                                <BarChart3
                                  size={14}
                                  style={{ marginRight: '4px' }}
                                />
                                Release grades
                              </button>
                            ) : alreadyReleased ? (
                              <button
                                type="button"
                                className={`${styles.actionBtn} ${styles.analyticsLinkBtn}`}
                                onClick={() => navigate('/teacher/analytics')}
                              >
                                <ExternalLink
                                  size={14}
                                  style={{ marginRight: '4px' }}
                                />
                                View analytics
                              </button>
                            ) : (
                              <button
                                type="button"
                                className={`${styles.actionBtn} ${styles.disabledReleaseBtn}`}
                                disabled
                                title={
                                  !quiz.isPublished
                                    ? 'Publish the quiz first'
                                    : 'No submissions yet'
                                }
                              >
                                <BarChart3
                                  size={14}
                                  style={{ marginRight: '4px' }}
                                />
                                {!quiz.isPublished
                                  ? 'Publish to release'
                                  : 'No submissions'}
                              </button>
                            )}

                            <button
                              type="button"
                              className={`${styles.actionBtn} ${styles.deleteBtn}`}
                              onClick={() =>
                                promptDelete(quiz.id, quiz.title)
                              }
                              title="Delete quiz"
                              aria-label="Delete quiz"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        <ConfirmModal
          isOpen={deleteModal.open}
          onClose={() => setDeleteModal({ open: false, quizId: null, title: '' })}
          onConfirm={handleDeleteQuiz}
          title="Delete Quiz"
          message={`Delete "${deleteModal.title}"? All questions and student submissions will be permanently removed.`}
          confirmLabel="Delete Quiz"
          confirmVariant="danger"
          loading={!!deleting}
        />

        <ConfirmModal
          isOpen={releaseModal.open}
          onClose={() => setReleaseModal({ open: false, quizId: null, title: '' })}
          onConfirm={handleReleaseResults}
          title="Release grades to students?"
          message={`Release results for "${releaseModal.title}"? Students who submitted will immediately see scores and which answers were correct.`}
          confirmLabel="Release grades"
          confirmVariant="primary"
          loading={!!releasing}
        />
      </div>
    </DashboardLayout>
  )
}

export default TeacherQuiz