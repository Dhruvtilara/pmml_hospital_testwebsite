import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import { isValidObjectId } from '../utils/validators.js';

export const getJwtSecret = () => process.env.JWT_SECRET || 'fallback-dev-secret-change-me';

export const authMiddleware = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : authHeader.trim();

    if (!token) {
      return res.status(401).json({
        success: false,
        error: 'No token provided',
        message: 'No token provided',
        code: 'AUTH_ERROR',
      });
    }

    const decoded = jwt.verify(token, getJwtSecret());
    const userId = String(decoded.sub || decoded.id || '');
    if (!isValidObjectId(userId)) {
      return res.status(401).json({
        success: false,
        error: 'Invalid token subject',
        message: 'Invalid token subject',
        code: 'AUTH_ERROR',
      });
    }

    const userDoc = await User.findById(userId).select('-password');
    if (!userDoc) {
      return res.status(401).json({
        success: false,
        error: 'User account no longer exists',
        message: 'User account no longer exists',
        code: 'AUTH_ERROR',
      });
    }
    if (userDoc.is_active === false) {
      return res.status(403).json({
        success: false,
        error: 'Account is deactivated',
        message: 'Account is deactivated',
        code: 'FORBIDDEN',
      });
    }

    req.user = {
      id: String(userDoc._id),
      sub: String(userDoc._id),
      role: userDoc.role,
      name: userDoc.name,
      email: userDoc.email,
      phone: userDoc.phone || '',
    };
    next();
  } catch (error) {
    return res.status(401).json({
      success: false,
      error: 'Invalid or expired token',
      message: 'Invalid or expired token',
      code: 'AUTH_ERROR',
    });
  }
};

export const roleMiddleware = (...roles) => {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        error: 'Insufficient permissions',
        message: 'Insufficient permissions',
        code: 'FORBIDDEN',
      });
    }
    next();
  };
};
