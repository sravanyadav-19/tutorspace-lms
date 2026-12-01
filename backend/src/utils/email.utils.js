import nodemailer from 'nodemailer'
import dotenv from 'dotenv'

dotenv.config()

// Parse FRONTEND_URL — accept comma-separated list, use only the first URL.
// This allows Render's environment variables to hold fallback domains
// without breaking email links.
const getFrontendUrl = () => {
  const raw = process.env.FRONTEND_URL || 'http://localhost:3000'
  return raw.split(',')[0].trim()
}

const FRONTEND_URL = getFrontendUrl()

// Create SMTP transporter (used on localhost when BREVO_API_KEY is not set)
const transporter = nodemailer.createTransport({
  host: process.env.EMAIL_HOST,
  port: Number(process.env.EMAIL_PORT) || 587,
  secure: Number(process.env.EMAIL_PORT) === 465,
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS
  }
})

const escapeHtml = (str) =>
  String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')

// Send email via Brevo HTTPS API (works on Render free tier where SMTP ports are blocked)
// Falls back to Nodemailer SMTP automatically when BREVO_API_KEY is not configured (e.g. localhost)
const sendEmail = async ({ to, subject, html }) => {
  const senderEmail = process.env.EMAIL_USER
  const brevoApiKey = process.env.BREVO_API_KEY

  if (brevoApiKey) {
    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'accept': 'application/json',
        'api-key': brevoApiKey,
        'content-type': 'application/json'
      },
      body: JSON.stringify({
        sender: { name: 'TutorSpace', email: senderEmail },
        to: [{ email: to }],
        subject,
        htmlContent: html
      })
    })

    if (!response.ok) {
      const errorText = await response.text().catch(() => '')
      throw new Error(`Brevo API error (${response.status}): ${errorText || response.statusText}`)
    }
    return
  }

  await transporter.sendMail({
    from: `"TutorSpace" <${senderEmail}>`,
    to,
    subject,
    html
  })
}

// Send 6-digit OTP email for student registration
export const sendOtpEmail = async (email, name, otp) => {
  const safeName = escapeHtml(name)
  const safeOtp = escapeHtml(otp)
  const year = new Date().getFullYear()

  await sendEmail({
    to: email,
    subject: 'Your TutorSpace Verification OTP',
    html: `
      <div style="font-family: 'Inter', sans-serif; max-width: 600px; margin: 0 auto; padding: 32px; background: #faf9f5;">
        <h1 style="font-family: monospace; color: #141413; font-size: 28px;">
          TutorSpace
        </h1>
        <h2 style="color: #141413; font-size: 22px;">
          Welcome, ${safeName}! 👋
        </h2>
        <p style="color: #3d3d3a; font-size: 15px; line-height: 1.6;">
          Use the one-time password (OTP) below to verify your email address. Once verified, your account request will be sent to the admin for approval.
        </p>
        <div style="background: #ffffff; border: 1px solid #e6dfd8; border-radius: 8px; padding: 20px; text-align: center; margin: 24px 0;">
          <span style="font-family: monospace; font-size: 32px; font-weight: bold; letter-spacing: 8px; color: #cc785c;">
            ${safeOtp}
          </span>
        </div>
        <p style="color: #6c6a64; font-size: 14px;">
          This OTP expires in 10 minutes. If you didn't create an account, please ignore this email.
        </p>
        <hr style="border: 1px solid #e6dfd8; margin: 24px 0;">
        <p style="color: #6c6a64; font-size: 13px;">
          © ${year} TutorSpace. Built with ❤️ for better learning.
        </p>
      </div>
    `
  })
}

// Send verification email
export const sendVerificationEmail = async (email, name, token) => {
  const verifyUrl = `${FRONTEND_URL}/verify-email/${token}`
  const safeName = escapeHtml(name)
  const year = new Date().getFullYear()

  await sendEmail({
    to: email,
    subject: 'Verify Your TutorSpace Account',
    html: `
      <div style="font-family: 'Inter', sans-serif; max-width: 600px; margin: 0 auto; padding: 32px; background: #faf9f5;">
        <h1 style="font-family: monospace; color: #141413; font-size: 28px;">
          TutorSpace
        </h1>
        <h2 style="color: #141413; font-size: 22px;">
          Welcome, ${safeName}! 👋
        </h2>
        <p style="color: #3d3d3a; font-size: 15px; line-height: 1.6;">
          Thanks for signing up! Please verify your email address to get started.
        </p>
        <a href="${verifyUrl}" 
           style="display: inline-block; background: #cc785c; color: white; 
                  padding: 12px 24px; border-radius: 6px; text-decoration: none;
                  font-weight: bold; font-size: 14px; margin: 24px 0;">
          Verify Email Address
        </a>
        <p style="color: #6c6a64; font-size: 14px;">
          If you didn't create an account, please ignore this email.
        </p>
        <hr style="border: 1px solid #e6dfd8; margin: 24px 0;">
        <p style="color: #6c6a64; font-size: 13px;">
          © ${year} TutorSpace. Built with ❤️ for better learning.
        </p>
      </div>
    `
  })
}

// Send password reset email
export const sendPasswordResetEmail = async (email, name, token) => {
  const resetUrl = `${FRONTEND_URL}/reset-password/${token}`
  const safeName = escapeHtml(name)
  const year = new Date().getFullYear()

  await sendEmail({
    to: email,
    subject: 'Reset Your TutorSpace Password',
    html: `
      <div style="font-family: 'Inter', sans-serif; max-width: 600px; margin: 0 auto; padding: 32px; background: #faf9f5;">
        <h1 style="font-family: monospace; color: #141413; font-size: 28px;">
          TutorSpace
        </h1>
        <h2 style="color: #141413; font-size: 22px;">
          Password Reset Request
        </h2>
        <p style="color: #3d3d3a; font-size: 15px; line-height: 1.6;">
          Hi ${safeName}, we received a request to reset your password.
        </p>
        <a href="${resetUrl}"
           style="display: inline-block; background: #cc785c; color: white;
                  padding: 12px 24px; border-radius: 6px; text-decoration: none;
                  font-weight: bold; font-size: 14px; margin: 24px 0;">
          Reset Password
        </a>
        <p style="color: #6c6a64; font-size: 14px;">
          This link expires in 1 hour. If you didn't request this, 
          please ignore this email.
        </p>
        <hr style="border: 1px solid #e6dfd8; margin: 24px 0;">
        <p style="color: #6c6a64; font-size: 13px;">
          © ${year} TutorSpace. Built with ❤️ for better learning.
        </p>
      </div>
    `
  })
}
