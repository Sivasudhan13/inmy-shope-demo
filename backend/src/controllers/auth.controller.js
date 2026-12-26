import { User, Business } from '../models/index.js';
import { ROLES, ROLE_PERMISSIONS } from '../config/permissions.js';
import { ApiError, sendSuccess, asyncHandler } from '../utils/apiResponse.js';
import { signAccessToken, signRefreshToken, verifyRefreshToken } from '../utils/jwt.js';
import { hashToken, generateRandomToken } from '../utils/crypto.js';
import { recordAuditLog } from '../services/audit.service.js';
import { env } from '../config/env.js';

const REFRESH_COOKIE_NAME = 'inmy_refresh_token';

const setRefreshCookie = (res, token) => {
  res.cookie(REFRESH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: env.NODE_ENV === 'production' ? 'strict' : 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/api/auth',
  });
};

const clearRefreshCookie = (res) => {
  res.clearCookie(REFRESH_COOKIE_NAME, {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: env.NODE_ENV === 'production' ? 'strict' : 'lax',
    path: '/api/auth',
  });
};

const buildUserResponse = (user, business = null) => ({
  id: user._id,
  name: user.name,
  email: user.email,
  phone: user.phone,
  role: user.role,
  permissions: ROLE_PERMISSIONS[user.role] || [],
  businessId: user.businessId || null,
  business: business
    ? {
        id: business._id,
        name: business.name,
        slug: business.slug,
        status: business.status,
      }
    : null,
  lastLoginAt: user.lastLoginAt,
});

const slugify = (text) =>
  text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');

export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  const user = await User.findOne({ email: email.toLowerCase() }).select(
    '+passwordHash +refreshSessions'
  );

  if (!user) {
    throw new ApiError(401, 'Invalid email or password');
  }

  if (user.status !== 'active') {
    throw new ApiError(403, 'Account is inactive or suspended');
  }

  const isMatch = await user.comparePassword(password);
  const loginRecord = {
    ipAddress: req.ip,
    userAgent: req.get('user-agent') || 'unknown',
    loggedInAt: new Date(),
    status: isMatch ? 'success' : 'failed',
  };

  if (!isMatch) {
    user.loginHistory = [loginRecord, ...(user.loginHistory || [])].slice(0, 20);
    await user.save();
    throw new ApiError(401, 'Invalid email or password');
  }

  let business = null;
  if (user.businessId) {
    business = await Business.findById(user.businessId);
    if (!business || business.status === 'suspended') {
      throw new ApiError(403, 'Associated business is unavailable or suspended');
    }
  }

  const tokenPayload = {
    sub: user._id.toString(),
    role: user.role,
    businessId: user.businessId ? user.businessId.toString() : null,
  };

  const accessToken = signAccessToken(tokenPayload);
  const refreshToken = signRefreshToken(tokenPayload);
  const refreshHash = hashToken(refreshToken);

  const activeSessions = (user.refreshSessions || []).filter(
    (s) => s.expiresAt > new Date()
  );
  activeSessions.push({
    tokenHash: refreshHash,
    userAgent: req.get('user-agent') || 'unknown',
    ipAddress: req.ip,
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
  });

  user.refreshSessions = activeSessions.slice(-10);
  user.lastLoginAt = new Date();
  user.loginHistory = [loginRecord, ...(user.loginHistory || [])].slice(0, 20);
  await user.save();

  await recordAuditLog({
    businessId: user.businessId,
    actorUserId: user._id,
    actorRole: user.role,
    action: 'auth.login',
    resourceType: 'User',
    resourceId: user._id,
    req,
  });

  setRefreshCookie(res, refreshToken);

  return sendSuccess(res, {
    message: 'Login successful',
    data: {
      accessToken,
      refreshToken,
      user: buildUserResponse(user, business),
    },
  });
});

export const refresh = asyncHandler(async (req, res) => {
  const incomingToken = req.cookies?.[REFRESH_COOKIE_NAME] || req.body?.refreshToken;
  if (!incomingToken) {
    throw new ApiError(401, 'Refresh token is required');
  }

  let decoded;
  try {
    decoded = verifyRefreshToken(incomingToken);
  } catch {
    throw new ApiError(401, 'Invalid or expired refresh token');
  }

  const user = await User.findById(decoded.sub).select('+refreshSessions');
  if (!user || user.status !== 'active') {
    throw new ApiError(401, 'User session is no longer valid');
  }

  const incomingHash = hashToken(incomingToken);
  const sessionIndex = (user.refreshSessions || []).findIndex(
    (s) => s.tokenHash === incomingHash && s.expiresAt > new Date()
  );

  if (sessionIndex === -1) {
    throw new ApiError(401, 'Refresh session revoked or expired');
  }

  const tokenPayload = {
    sub: user._id.toString(),
    role: user.role,
    businessId: user.businessId ? user.businessId.toString() : null,
  };

  const newAccessToken = signAccessToken(tokenPayload);
  const newRefreshToken = signRefreshToken(tokenPayload);

  // Rotate refresh token
  user.refreshSessions.splice(sessionIndex, 1, {
    tokenHash: hashToken(newRefreshToken),
    userAgent: req.get('user-agent') || 'unknown',
    ipAddress: req.ip,
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
  });
  await user.save();

  setRefreshCookie(res, newRefreshToken);

  return sendSuccess(res, {
    message: 'Token refreshed',
    data: {
      accessToken: newAccessToken,
      refreshToken: newRefreshToken,
    },
  });
});

export const logout = asyncHandler(async (req, res) => {
  const incomingToken = req.cookies?.[REFRESH_COOKIE_NAME] || req.body?.refreshToken;

  if (req.user && incomingToken) {
    const incomingHash = hashToken(incomingToken);
    await User.updateOne(
      { _id: req.user._id },
      { $pull: { refreshSessions: { tokenHash: incomingHash } } }
    );
    await recordAuditLog({
      businessId: req.user.businessId,
      actorUserId: req.user._id,
      actorRole: req.user.role,
      action: 'auth.logout',
      resourceType: 'User',
      resourceId: req.user._id,
      req,
    });
  }

  clearRefreshCookie(res);
  return sendSuccess(res, { message: 'Logged out successfully' });
});

export const forgotPassword = asyncHandler(async (req, res) => {
  const { email } = req.body;
  const user = await User.findOne({ email: email.toLowerCase() });

  // Always return success to prevent email enumeration
  if (!user) {
    return sendSuccess(res, {
      message: 'If an account with that email exists, a password reset link has been generated.',
    });
  }

  const rawToken = generateRandomToken(32);
  user.passwordResetTokenHash = hashToken(rawToken);
  user.passwordResetExpiresAt = new Date(Date.now() + 30 * 60 * 1000); // 30 mins
  await user.save();

  await recordAuditLog({
    businessId: user.businessId,
    actorUserId: user._id,
    actorRole: user.role,
    action: 'auth.forgot_password',
    resourceType: 'User',
    resourceId: user._id,
    req,
  });

  return sendSuccess(res, {
    message: 'If an account with that email exists, a password reset link has been generated.',
    // In development only, expose token for testing without SMTP
    data: env.NODE_ENV === 'development' ? { resetToken: rawToken } : null,
  });
});

export const resetPassword = asyncHandler(async (req, res) => {
  const { token, password } = req.body;
  const tokenHash = hashToken(token);

  const user = await User.findOne({
    passwordResetTokenHash: tokenHash,
    passwordResetExpiresAt: { $gt: new Date() },
  }).select('+passwordHash +refreshSessions');

  if (!user) {
    throw new ApiError(400, 'Invalid or expired password reset token');
  }

  user.passwordHash = password;
  user.passwordResetTokenHash = undefined;
  user.passwordResetExpiresAt = undefined;
  user.refreshSessions = []; // Invalidate all active sessions on password reset
  await user.save();

  await recordAuditLog({
    businessId: user.businessId,
    actorUserId: user._id,
    actorRole: user.role,
    action: 'auth.reset_password',
    resourceType: 'User',
    resourceId: user._id,
    req,
  });

  return sendSuccess(res, { message: 'Password reset successful. Please log in again.' });
});

export const getMe = asyncHandler(async (req, res) => {
  let business = null;
  if (req.user.businessId) {
    business = await Business.findById(req.user.businessId);
  }
  return sendSuccess(res, {
    message: 'Authenticated user profile',
    data: {
      user: buildUserResponse(req.user, business),
    },
  });
});

export const getLoginHistory = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).select('loginHistory lastLoginAt');
  return sendSuccess(res, {
    message: 'Login history retrieved',
    data: {
      lastLoginAt: user?.lastLoginAt || null,
      history: user?.loginHistory || [],
    },
  });
});

export const registerBusiness = asyncHandler(async (req, res) => {
  const { businessName, businessEmail, phone, ownerName, ownerEmail, password } = req.body;

  const existingUser = await User.findOne({ email: ownerEmail.toLowerCase() });
  if (existingUser) {
    throw new ApiError(409, 'An account with this owner email already exists');
  }

  const baseSlug = slugify(businessName) || 'business';
  const existingSlug = await Business.findOne({ slug: baseSlug });
  const finalSlug = existingSlug ? `${baseSlug}-${Date.now().toString().slice(-4)}` : baseSlug;

  const business = await Business.create({
    name: businessName,
    slug: finalSlug,
    email: businessEmail.toLowerCase(),
    phone,
  });

  const owner = await User.create({
    businessId: business._id,
    name: ownerName,
    email: ownerEmail.toLowerCase(),
    phone,
    passwordHash: password,
    role: ROLES.BUSINESS_OWNER,
  });

  business.ownerId = owner._id;
  await business.save();

  await recordAuditLog({
    businessId: business._id,
    actorUserId: owner._id,
    actorRole: owner.role,
    action: 'business.register',
    resourceType: 'Business',
    resourceId: business._id,
    req,
  });

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Business and owner account registered successfully',
    data: {
      business: {
        id: business._id,
        name: business.name,
        slug: business.slug,
        email: business.email,
      },
      owner: buildUserResponse(owner, business),
    },
  });
});
