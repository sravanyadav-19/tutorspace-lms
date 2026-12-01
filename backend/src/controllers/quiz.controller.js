import { prisma } from '../lib/prisma.js'

async function hasClassAccess(userId, userRole, classId) {
  if (userRole === 'admin') return true
  const enrollment = await prisma.classEnrollment.findUnique({
    where: { userId_classId: { userId, classId } }
  })
  return Boolean(enrollment)
}

export const createQuiz = async (req, res) => {
  try {
    const { title, description, classId, timeLimit, questions } = req.body
    const teacherId = req.user.id

    const quiz = await prisma.quiz.create({
      data: {
        title,
        description,
        classId: parseInt(classId),
        createdById: teacherId,
        timeLimit: timeLimit ? parseInt(timeLimit) : null,
        isPublished: false,
        questions: {
          create: (Array.isArray(questions) ? questions : []).map((q, index) => ({
            questionText: q.questionText,
            questionType: q.questionType || 'multiple_choice',
            options: Array.isArray(q.options) ? q.options : [],
            correctAnswer: q.correctAnswer,
            points: q.points ? parseInt(q.points) : 1,
            orderNumber: index + 1
          }))
        }
      },
      include: {
        questions: true,
        class: { select: { name: true, subject: true } }
      }
    })

    res.status(201).json({
      success: true,
      message: 'Quiz created successfully',
      data: { quiz }
    })
  } catch (error) {
    console.error('Create quiz error:', error)
    res.status(500).json({
      success: false,
      message: 'Failed to create quiz'
    })
  }
}

export const getClassQuizzes = async (req, res) => {
  try {
    const classId = parseInt(req.params.classId, 10)
    if (Number.isNaN(classId)) {
      return res.status(400).json({ success: false, message: 'Invalid class id' })
    }

    const allowed = await hasClassAccess(req.user.id, req.user.role, classId)
    if (!allowed) {
      return res.status(403).json({ success: false, message: 'You do not have access to this class' })
    }

    const quizzes = await prisma.quiz.findMany({
      where: { classId },
      include: {
        _count: {
          select: {
            questions: true,
            submissions: true
          }
        },
        // Lightweight release status for teacher list / analytics sidebars
        submissions: {
          select: { id: true, isReleased: true }
        },
        createdBy: { select: { name: true } }
      },
      orderBy: { createdAt: 'desc' }
    })

    // Attach summary fields so the UI doesn't re-count every render
    const withSummary = quizzes.map((q) => {
      const subs = Array.isArray(q.submissions) ? q.submissions : []
      const submissionCount = subs.length || q._count?.submissions || 0
      const releasedCount = subs.filter((s) => s.isReleased).length
      const allReleased =
        submissionCount > 0 && releasedCount === submissionCount
      const { submissions, ...rest } = q
      return {
        ...rest,
        submissionCount,
        releasedCount,
        allReleased,
        hasUnreleased: submissionCount > 0 && releasedCount < submissionCount
      }
    })

    res.status(200).json({
      success: true,
      data: { quizzes: withSummary }
    })
  } catch (error) {
    console.error('Get class quizzes error:', error)
    res.status(500).json({
      success: false,
      message: 'Failed to get quizzes'
    })
  }
}

export const getQuizById = async (req, res) => {
  try {
    const { quizId } = req.params
    const userRole = req.user.role

    const quiz = await prisma.quiz.findUnique({
      where: { id: parseInt(quizId) },
      include: {
        questions: { orderBy: { orderNumber: 'asc' } },
        class: { select: { name: true, subject: true } },
        _count: { select: { submissions: true } }
      }
    })

    if (!quiz) {
      return res.status(404).json({
        success: false,
        message: 'Quiz not found'
      })
    }

    // Strip correctAnswer from questions for non-teacher/admin users
    // (defense-in-depth — the route also has authorize('teacher', 'admin'))
    if (userRole !== 'teacher' && userRole !== 'admin') {
      quiz.questions = quiz.questions.map(q => {
        const { correctAnswer, ...rest } = q
        return rest
      })
    }

    res.status(200).json({
      success: true,
      data: { quiz }
    })
  } catch (error) {
    console.error('Get quiz error:', error)
    res.status(500).json({
      success: false,
      message: 'Failed to get quiz'
    })
  }
}

export const togglePublishQuiz = async (req, res) => {
  try {
    const { quizId } = req.params
    const teacherId = req.user.id

    const quiz = await prisma.quiz.findUnique({
      where: { id: parseInt(quizId) }
    })

    if (!quiz) {
      return res.status(404).json({
        success: false,
        message: 'Quiz not found'
      })
    }

    if (quiz.createdById !== teacherId) {
      return res.status(403).json({
        success: false,
        message: 'You can only publish your own quizzes'
      })
    }

    const updated = await prisma.quiz.update({
      where: { id: parseInt(quizId) },
      data: { isPublished: !quiz.isPublished }
    })

    res.status(200).json({
      success: true,
      message: updated.isPublished ? 'Quiz published!' : 'Quiz unpublished',
      data: { quiz: updated }
    })
  } catch (error) {
    console.error('Toggle publish error:', error)
    res.status(500).json({
      success: false,
      message: 'Failed to update quiz'
    })
  }
}

export const deleteQuiz = async (req, res) => {
  try {
    const { quizId } = req.params
    const teacherId = req.user.id

    const quiz = await prisma.quiz.findUnique({
      where: { id: parseInt(quizId) }
    })

    if (!quiz) {
      return res.status(404).json({
        success: false,
        message: 'Quiz not found'
      })
    }

    if (quiz.createdById !== teacherId) {
      return res.status(403).json({
        success: false,
        message: 'You can only delete your own quizzes'
      })
    }

    const id = parseInt(quizId, 10)
    await prisma.$transaction([
      prisma.quizAnswer.deleteMany({
        where: { submission: { quizId: id } }
      }),
      prisma.quizSubmission.deleteMany({
        where: { quizId: id }
      }),
      prisma.quizQuestion.deleteMany({
        where: { quizId: id }
      }),
      prisma.quiz.delete({
        where: { id }
      })
    ])

    res.status(200).json({
      success: true,
      message: 'Quiz deleted successfully'
    })
  } catch (error) {
    console.error('Delete quiz error:', error)
    res.status(500).json({
      success: false,
      message: 'Failed to delete quiz'
    })
  }
}

export const getStudentQuizzes = async (req, res) => {
  try {
    const studentId = req.user.id

    const enrollments = await prisma.classEnrollment.findMany({
      where: { userId: studentId },
      select: { classId: true }
    })

    const classIds = enrollments.map(e => e.classId)

    const quizzes = await prisma.quiz.findMany({
      where: {
        classId: { in: classIds },
        isPublished: true
      },
      include: {
        class: { select: { name: true, subject: true } },
        _count: { select: { questions: true } },
        submissions: {
          where: { studentId },
          select: {
            id: true,
            score: true,
            totalPoints: true,
            submittedAt: true,
            isReleased: true
          }
        }
      },
      orderBy: { createdAt: 'desc' }
    })

    res.status(200).json({
      success: true,
      data: { quizzes }
    })
  } catch (error) {
    console.error('Get student quizzes error:', error)
    res.status(500).json({
      success: false,
      message: 'Failed to get quizzes'
    })
  }
}

export const getQuizForStudent = async (req, res) => {
  try {
    const { quizId } = req.params
    const studentId = req.user.id

    const quiz = await prisma.quiz.findUnique({
      where: {
        id: parseInt(quizId),
        isPublished: true
      },
      include: {
        questions: {
          orderBy: { orderNumber: 'asc' },
          select: {
            id: true,
            questionText: true,
            questionType: true,
            options: true,
            points: true,
            orderNumber: true
          }
        },
        class: { select: { name: true, subject: true } }
      }
    })

    if (!quiz) {
      return res.status(404).json({
        success: false,
        message: 'Quiz not found or not published'
      })
    }

    const enrolled = await hasClassAccess(studentId, req.user.role, quiz.classId)
    if (!enrolled) {
      return res.status(403).json({
        success: false,
        message: 'You are not enrolled in this class'
      })
    }

    const existingSubmission = await prisma.quizSubmission.findUnique({
      where: {
        quizId_studentId: {
          quizId: parseInt(quizId),
          studentId
        }
      }
    })

    if (existingSubmission) {
      return res.status(400).json({
        success: false,
        message: 'You have already submitted this quiz'
      })
    }

    res.status(200).json({
      success: true,
      data: { quiz }
    })
  } catch (error) {
    console.error('Get quiz for student error:', error)
    res.status(500).json({
      success: false,
      message: 'Failed to get quiz'
    })
  }
}

export const submitQuiz = async (req, res) => {
  try {
    const { quizId } = req.params
    const studentId = req.user.id
    const { answers, tabSwitches = 0, fullscreenExits = 0 } = req.body

    const quiz = await prisma.quiz.findUnique({
      where: {
        id: parseInt(quizId),
        isPublished: true
      },
      include: { questions: true }
    })

    if (!quiz) {
      return res.status(404).json({
        success: false,
        message: 'Quiz not found'
      })
    }

    const enrolled = await hasClassAccess(studentId, req.user.role, quiz.classId)
    if (!enrolled) {
      return res.status(403).json({
        success: false,
        message: 'You are not enrolled in this class'
      })
    }

    const existing = await prisma.quizSubmission.findUnique({
      where: {
        quizId_studentId: {
          quizId: parseInt(quizId),
          studentId
        }
      }
    })

    if (existing) {
      return res.status(400).json({
        success: false,
        message: 'You have already submitted this quiz'
      })
    }

    // Total points must come from all quiz questions, not only submitted answers
    const totalPoints = quiz.questions.reduce((sum, q) => sum + (q.points || 0), 0)
    let totalScore = 0
    const seenQuestionIds = new Set()

    const gradedAnswers = (Array.isArray(answers) ? answers : []).map(answer => {
      const qId = parseInt(answer.questionId, 10)
      if (Number.isNaN(qId) || seenQuestionIds.has(qId)) return null
      seenQuestionIds.add(qId)

      const question = quiz.questions.find(q => q.id === qId)
      if (!question) return null

      const studentAnswerText = String(answer.studentAnswer ?? '')
      const isCorrect =
        studentAnswerText.trim().toLowerCase() ===
        String(question.correctAnswer ?? '').trim().toLowerCase()

      const pointsEarned = isCorrect ? question.points : 0
      totalScore += pointsEarned

      return {
        questionId: qId,
        studentAnswer: studentAnswerText,
        isCorrect,
        pointsEarned
      }
    }).filter(Boolean)

    const submission = await prisma.quizSubmission.create({
      data: {
        quizId: parseInt(quizId),
        studentId,
        score: totalScore,
        totalPoints,
        tabSwitches: Math.max(0, parseInt(tabSwitches, 10) || 0),
        fullscreenExits: Math.max(0, parseInt(fullscreenExits, 10) || 0),
        submittedAt: new Date(),
        gradedAt: new Date(),
        isReleased: false,
        answers: { create: gradedAnswers }
      },
      include: { answers: true }
    })

    res.status(201).json({
      success: true,
      message: 'Quiz submitted successfully!',
      data: {
        submission: {
          id: submission.id,
          score: submission.score,
          totalPoints: submission.totalPoints,
          submittedAt: submission.submittedAt
        }
      }
    })
  } catch (error) {
    console.error('Submit quiz error:', error)
    res.status(500).json({
      success: false,
      message: 'Failed to submit quiz'
    })
  }
}

export const getQuizSubmissions = async (req, res) => {
  try {
    const id = parseInt(req.params.quizId, 10)
    if (Number.isNaN(id)) {
      return res.status(400).json({ success: false, message: 'Invalid quiz id' })
    }

    const quiz = await prisma.quiz.findUnique({
      where: { id },
      select: { createdById: true, classId: true }
    })
    if (!quiz) {
      return res.status(404).json({ success: false, message: 'Quiz not found' })
    }
    if (req.user.role !== 'admin' && quiz.createdById !== req.user.id) {
      return res.status(403).json({ success: false, message: 'You can only view submissions for your own quizzes' })
    }

    const submissions = await prisma.quizSubmission.findMany({
      where: { quizId: id },
      include: {
        student: { select: { id: true, name: true, email: true } },
        answers: {
          include: {
            question: {
              select: { questionText: true, points: true }
            }
          }
        }
      },
      orderBy: { submittedAt: 'desc' }
    })

    res.status(200).json({
      success: true,
      data: { submissions }
    })
  } catch (error) {
    console.error('Get submissions error:', error)
    res.status(500).json({
      success: false,
      message: 'Failed to get submissions'
    })
  }
}

export const releaseResults = async (req, res) => {
  try {
    const id = parseInt(req.params.quizId, 10)
    if (Number.isNaN(id)) {
      return res.status(400).json({ success: false, message: 'Invalid quiz id' })
    }

    const quiz = await prisma.quiz.findUnique({
      where: { id },
      select: { createdById: true }
    })
    if (!quiz) {
      return res.status(404).json({ success: false, message: 'Quiz not found' })
    }
    if (req.user.role !== 'admin' && quiz.createdById !== req.user.id) {
      return res.status(403).json({ success: false, message: 'You can only release results for your own quizzes' })
    }

    const pending = await prisma.quizSubmission.count({
      where: { quizId: id, isReleased: false }
    })

    if (pending === 0) {
      const total = await prisma.quizSubmission.count({ where: { quizId: id } })
      if (total === 0) {
        return res.status(400).json({
          success: false,
          message: 'No student submissions yet. Nothing to release.'
        })
      }
      return res.status(200).json({
        success: true,
        message: 'Grades were already released to all students.',
        data: { alreadyReleased: true, releasedCount: total }
      })
    }

    const result = await prisma.quizSubmission.updateMany({
      where: { quizId: id, isReleased: false },
      data: { isReleased: true }
    })

    res.status(200).json({
      success: true,
      message: `Results released to ${result.count} student${result.count === 1 ? '' : 's'}!`,
      data: { releasedCount: result.count }
    })
  } catch (error) {
    console.error('Release results error:', error)
    res.status(500).json({
      success: false,
      message: 'Failed to release results'
    })
  }
}

export const getStudentResults = async (req, res) => {
  try {
    const studentId = req.user.id

    const submissions = await prisma.quizSubmission.findMany({
      where: {
        studentId,
        isReleased: true
      },
      include: {
        quiz: {
          select: {
            title: true,
            class: { select: { name: true, subject: true } }
          }
        },
        answers: {
          include: {
            question: {
              select: {
                questionText: true,
                correctAnswer: true,
                points: true
              }
            }
          }
        }
      },
      orderBy: { submittedAt: 'desc' }
    })

    res.status(200).json({
      success: true,
      data: { submissions }
    })
  } catch (error) {
    console.error('Get student results error:', error)
    res.status(500).json({
      success: false,
      message: 'Failed to get results'
    })
  }
}