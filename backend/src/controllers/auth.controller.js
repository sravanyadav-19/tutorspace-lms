import bcrypt from 'bcryptjs'
import { prisma, withRetry } from '../lib/prisma.js'
import {
  generateAccessToken,
  generateRandomToken,
  generateOtp
} from '../utils/jwt.utils.js'
import {
  sendOtpEmail,
  sendVerificationEmail,
  sendPasswordResetEmail
} from '../utils/email.utils.js'

// ================================
// REGISTER
// POST /api/auth/register
// ================================
const normalizeEmail = (email) => String(email || '').trim().toLowerCase()

export const register = async (req, res) => {
  try {
    const { password, role } = req.body
    const email = normalizeEmail(req.body.email)
    const name = String(req.body.name || '').trim()

    // Validate required fields
    if (!email || !password || !name || !role) {
      return res.status(400).json({
        success: false,
        message: 'Please provide email, password, name, and role'
      })
    }

    // Restrict student registration to @vitapstudent.ac.in emails
    if (!email.endsWith('@vitapstudent.ac.in')) {
      return res.status(400).json({
        success: false,
        message: 'Only @vitapstudent.ac.in email addresses are allowed for student registration'
      })
    }

    // Validate role
    const validRoles = ['student']
    if (!validRoles.includes(role)) {
      return res.status(400).json({
        success: false,
        message: 'Role must be student'
      })
    }

    // Check if email already exists (case-insensitive for legacy rows)
    const existingUser = await prisma.user.findFirst({
      where: { email: { equals: email, mode: 'insensitive' } }
    })

    if (existingUser && existingUser.status !== 'unverified') {
      return res.status(409).json({
        success: false,
        message: 'Email already registered. Please login.'
      })
    }

    // Validate password strength
    if (password.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 6 characters'
      })
    }

    // Get role from database
    const userRole = await prisma.role.findUnique({
      where: { name: role }
    })

    if (!userRole) {
      return res.status(400).json({
        success: false,
        message: 'Invalid role specified'
      })
    }

    // Hash password
    const saltRounds = 12
    const passwordHash = await bcrypt.hash(password, saltRounds)

    // Generate 6-digit OTP valid for 10 minutes
    const otp = generateOtp()
    const otpPayload = `${otp}:${Date.now() + 10 * 60 * 1000}`

    // Create or refresh unverified user — stays 'unverified' until OTP is confirmed
    const user = existingUser
      ? await prisma.user.update({
          where: { id: existingUser.id },
          data: {
            name,
            passwordHash,
            status: 'unverified',
            emailVerified: false,
            emailVerifyToken: otpPayload
          },
          select: {
            id: true,
            email: true,
            name: true,
            status: true,
            emailVerified: true,
            createdAt: true,
            role: { select: { name: true } }
          }
        })
      : await prisma.user.create({
          data: {
            email,
            passwordHash,
            name,
            roleId: userRole.id,
            status: 'unverified',
            emailVerified: false,
            emailVerifyToken: otpPayload
          },
          select: {
            id: true,
            email: true,
            name: true,
            status: true,
            emailVerified: true,
            createdAt: true,
            role: { select: { name: true } }
          }
        })

    // Send OTP email
    try {
      await sendOtpEmail(email, name, otp)
    } catch (emailError) {
      console.error('OTP email send failed:', emailError.message)
      return res.status(500).json({
        success: false,
        message: 'Failed to send verification OTP email. Please try again.'
      })
    }

    res.status(201).json({
      success: true,
      message: 'OTP sent to your email! Enter the 6-digit code to submit your account for admin approval.',
      data: { user, requiresOtp: true }
    })

  } catch (error) {
    console.error('Register error:', error)
    res.status(500).json({
      success: false,
      message: 'Registration failed. Please try again.'
    })
  }
}

// ================================
// LOGIN
// POST /api/auth/login
// ================================
export const login = async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email)
    const password = req.body.password

    // Validate required fields
    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Please provide email and password'
      })
    }

    // Find user with role (case-insensitive email match so legacy
    // mixed-case rows and typed capitals still authenticate).
    // withRetry: idle dropped DB connections reconnect instead of 500.
    const user = await withRetry(
      () => prisma.user.findFirst({
        where: { email: { equals: email, mode: 'insensitive' } },
        include: { role: true }
      }),
      { label: 'auth.login' }
    )

    // Check if user exists
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password'
      })
    }

    // Check password
    const isPasswordValid = await bcrypt.compare(password, user.passwordHash)

    if (!isPasswordValid) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password'
      })
    }

    // Check account status — distinct messages (do not collapse into
    // "invalid password" or the admin-approve flow looks broken)
    if (user.status === 'unverified') {
      return res.status(403).json({
        success: false,
        message: 'Please verify your email with the OTP sent to your inbox before logging in.'
      })
    }

    if (user.status === 'pending') {
      return res.status(403).json({
        success: false,
        message: 'Your account is pending admin approval. Please wait.'
      })
    }

    if (user.status === 'inactive') {
      return res.status(403).json({
        success: false,
        message: 'Your account has been deactivated. Contact admin.'
      })
    }

    if (user.status !== 'active') {
      return res.status(403).json({
        success: false,
        message: 'Your account is not active. Contact admin.'
      })
    }

    // Heal legacy mixed-case emails so future exact lookups stay consistent
    if (user.email !== email) {
      try {
        await prisma.user.update({
          where: { id: user.id },
          data: { email }
        })
        user.email = email
      } catch (normalizeErr) {
        // Non-fatal (unique constraint race); login can still proceed
        console.warn('Email normalize on login skipped:', normalizeErr.message)
      }
    }

    // Generate token
    const token = generateAccessToken(user.id, user.role.name)

    // Return user data (exclude sensitive fields)
    const userData = {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role.name,
      status: user.status,
      nameUpdatedAt: user.nameUpdatedAt
    }

    res.json({
      success: true,
      message: 'Login successful!',
      data: {
        user: userData,
        token
      }
    })

  } catch (error) {
    console.error('Login error:', error)
    res.status(500).json({
      success: false,
      message: 'Login failed. Please try again.'
    })
  }
}

// ================================
// GET PROFILE
// GET /api/auth/profile
// ================================
export const getProfile = async (req, res) => {
  try {
    const userId = req.user.id

    // Find user with role
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: { 
        role: {
          select: { name: true }
        }
      }
    })

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      })
    }

    // Return user data (exclude sensitive fields)
    const userData = {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role.name,
      status: user.status,
      emailVerified: user.emailVerified,
      nameUpdatedAt: user.nameUpdatedAt,
      createdAt: user.createdAt
    }

    res.json({
      success: true,
      message: 'Profile retrieved successfully',
      data: { user: userData }
    })

  } catch (error) {
    console.error('Get profile error:', error)
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve profile'
    })
  }
}

// ================================
// VERIFY OTP
// POST /api/auth/verify-otp
// ================================
export const verifyOtp = async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email)
    const otp = String(req.body.otp || '').trim()

    if (!email || !otp) {
      return res.status(400).json({
        success: false,
        message: 'Email and 6-digit OTP are required'
      })
    }

    const user = await prisma.user.findFirst({
      where: { email: { equals: email, mode: 'insensitive' } }
    })

    if (!user || user.status !== 'unverified' || !user.emailVerifyToken) {
      return res.status(400).json({
        success: false,
        message: 'Invalid or expired OTP'
      })
    }

    const [storedOtp, expiresAtRaw] = String(user.emailVerifyToken).split(':')
    const expiresAt = Number(expiresAtRaw)

    if (!storedOtp || storedOtp !== otp) {
      return res.status(400).json({
        success: false,
        message: 'Incorrect OTP. Please check your email and try again.'
      })
    }

    if (!Number.isFinite(expiresAt) || Date.now() > expiresAt) {
      return res.status(400).json({
        success: false,
        message: 'OTP has expired. Please request a new OTP.'
      })
    }

    // OTP verified — now send the account request to Admin for approval
    await prisma.user.update({
      where: { id: user.id },
      data: {
        emailVerified: true,
        emailVerifyToken: null,
        status: 'pending'
      }
    })

    res.json({
      success: true,
      message: 'Email verified! Your account request has been sent to the admin for approval.'
    })
  } catch (error) {
    console.error('Verify OTP error:', error)
    res.status(500).json({
      success: false,
      message: 'OTP verification failed. Please try again.'
    })
  }
}

// ================================
// RESEND OTP
// POST /api/auth/resend-otp
// ================================
export const resendOtp = async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email)

    if (!email) {
      return res.status(400).json({
        success: false,
        message: 'Email is required'
      })
    }

    const user = await prisma.user.findFirst({
      where: { email: { equals: email, mode: 'insensitive' } }
    })

    if (!user || user.status !== 'unverified') {
      return res.status(400).json({
        success: false,
        message: 'No pending OTP verification found for this email.'
      })
    }

    const otp = generateOtp()
    const otpPayload = `${otp}:${Date.now() + 10 * 60 * 1000}`

    await prisma.user.update({
      where: { id: user.id },
      data: { emailVerifyToken: otpPayload }
    })

    await sendOtpEmail(email, user.name, otp)

    res.json({
      success: true,
      message: 'A new 6-digit OTP has been sent to your email.'
    })
  } catch (error) {
    console.error('Resend OTP error:', error)
    res.status(500).json({
      success: false,
      message: 'Failed to resend OTP. Please try again.'
    })
  }
}

// ================================
// VERIFY EMAIL
// GET /api/auth/verify-email/:token
// ================================
export const verifyEmail = async (req, res) => {
  try {
    const { token } = req.params

    // Find user with token
    const user = await prisma.user.findFirst({
      where: { emailVerifyToken: token }
    })

    if (!user) {
      return res.status(400).json({
        success: false,
        message: 'Invalid or expired verification token'
      })
    }

    // Update user as verified
    await prisma.user.update({
      where: { id: user.id },
      data: {
        emailVerified: true,
        emailVerifyToken: null
      }
    })

    res.json({
      success: true,
      message: 'Email verified successfully! Please wait for admin approval.'
    })

  } catch (error) {
    console.error('Verify email error:', error)
    res.status(500).json({
      success: false,
      message: 'Email verification failed. Please try again.'
    })
  }
}

// ================================
// FORGOT PASSWORD
// POST /api/auth/forgot-password
// ================================
export const forgotPassword = async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email)

    if (!email) {
      return res.status(400).json({
        success: false,
        message: 'Please provide your email'
      })
    }

    // Find user (case-insensitive)
    const user = await prisma.user.findFirst({
      where: { email: { equals: email, mode: 'insensitive' } }
    })

    // Always return success (don't reveal if email exists)
    if (!user) {
      return res.json({
        success: true,
        message: 'If that email exists, a reset link has been sent.'
      })
    }

    // Generate reset token
    const resetToken = generateRandomToken()
    const resetExpiry = new Date(Date.now() + 60 * 60 * 1000) // 1 hour

    // Save token to database
    await prisma.user.update({
      where: { id: user.id },
      data: {
        resetPasswordToken: resetToken,
        resetPasswordExpiry: resetExpiry
      }
    })

    // Send email
    try {
      await sendPasswordResetEmail(email, user.name, resetToken)
    } catch (emailError) {
      console.error('Reset email failed:', emailError.message)
    }

    res.json({
      success: true,
      message: 'If that email exists, a reset link has been sent.'
    })

  } catch (error) {
    console.error('Forgot password error:', error)
    res.status(500).json({
      success: false,
      message: 'Request failed. Please try again.'
    })
  }
}

// ================================
// RESET PASSWORD
// POST /api/auth/reset-password
// ================================
export const resetPassword = async (req, res) => {
  try {
    const { token, newPassword } = req.body

    if (!token || !newPassword) {
      return res.status(400).json({
        success: false,
        message: 'Token and new password are required'
      })
    }

    if (newPassword.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 6 characters'
      })
    }

    // Find user with valid token
    const user = await prisma.user.findFirst({
      where: {
        resetPasswordToken: token,
        resetPasswordExpiry: { gt: new Date() }
      }
    })

    if (!user) {
      return res.status(400).json({
        success: false,
        message: 'Invalid or expired reset token'
      })
    }

    // Hash new password
    const passwordHash = await bcrypt.hash(newPassword, 12)

    // Update password and clear reset token
    await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash,
        resetPasswordToken: null,
        resetPasswordExpiry: null
      }
    })

    res.json({
      success: true,
      message: 'Password reset successful! Please login with your new password.'
    })

  } catch (error) {
    console.error('Reset password error:', error)
    res.status(500).json({
      success: false,
      message: 'Password reset failed. Please try again.'
    })
  }
}