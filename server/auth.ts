import jwt from 'jsonwebtoken';
import { Request, Response, NextFunction } from 'express';

const JWT_SECRET = process.env.JWT_SECRET || 'medflow-secret-health-system-key-2026';

export interface AuthUser {
  id: string;
  hospital_id: string;
  username: string;
  role: 'admin' | 'receptionist' | 'doctor';
  full_name: string;
  department_id: string | null;
  hospital_code?: string;
  hospital_name?: string;
}

export function generateToken(user: AuthUser): string {
  return jwt.sign(
    {
      id: user.id,
      hospital_id: user.hospital_id,
      username: user.username,
      role: user.role,
      full_name: user.full_name,
      department_id: user.department_id,
      hospital_code: user.hospital_code,
      hospital_name: user.hospital_name,
    },
    JWT_SECRET,
    { expiresIn: '24h' }
  );
}

export interface AuthenticatedRequest extends Request {
  user?: AuthUser;
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required. Missing or invalid Bearer token.' });
  }

  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as AuthUser;
    req.user = decoded;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Session expired or invalid token. Please log in again.' });
  }
}

export function requireRole(allowedRoles: Array<'admin' | 'receptionist' | 'doctor'>) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ error: `Access denied. Requires one of: ${allowedRoles.join(', ')}.` });
    }
    next();
  };
}
