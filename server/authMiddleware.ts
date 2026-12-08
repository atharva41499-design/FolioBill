import fs from 'node:fs';
import path from 'node:path';
import type { NextFunction, Request, Response } from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

export interface AuthenticatedRequest extends Request {
  authUid?: string;
  authEmail?: string;
}

function resolveFirebaseProjectId(): string | null {
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(configPath)) return null;
    const raw = fs.readFileSync(configPath, 'utf8');
    const parsed = JSON.parse(raw) as { projectId?: string };
    const projectId = parsed.projectId?.trim() || '';
    if (!projectId || projectId === 'remixed-project-id') {
      return null;
    }
    return projectId;
  } catch {
    return null;
  }
}

function getFirebaseAdminAuth() {
  const projectId = resolveFirebaseProjectId();
  if (!projectId) {
    throw new Error('Firebase project configuration is missing or not provisioned.');
  }
  const app = getApps().length > 0 ? getApp() : initializeApp({ projectId });
  return getAuth(app);
}

export async function requireVerifiedFirebaseUser(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const header = req.headers.authorization || '';
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  const idToken = match?.[1]?.trim();

  if (!idToken) {
    res.status(401).json({
      error: 'Sign in required. Missing Firebase authorization token.',
    });
    return;
  }

  try {
    const adminAuth = getFirebaseAdminAuth();
    // verifyIdToken(token) works on any Firebase project (including Starter Tier) with no IAM required.
    const decoded = await adminAuth.verifyIdToken(idToken);
    if (!decoded.uid) {
      res.status(401).json({ error: 'Invalid authentication token.' });
      return;
    }
    if (decoded.email_verified !== true) {
      res.status(403).json({
        error:
          'Verify your email address first before running automated server dispatches.',
      });
      return;
    }
    req.authUid = decoded.uid;
    req.authEmail = typeof decoded.email === 'string' ? decoded.email : '';
    next();
  } catch {
    res.status(401).json({
      error: 'Your sign-in session expired or is invalid. Please sign in again.',
    });
  }
}
