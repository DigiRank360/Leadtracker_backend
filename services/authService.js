import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import User from '../models/User.js';
import { signToken } from '../middleware/auth.js';

const scrypt = promisify(scryptCallback);
const publicUser = (user) => ({ id: String(user._id), name: user.name, email: user.email, workspace: user.workspace, plan: user.plan });

async function hashPassword(password, salt = randomBytes(16).toString('hex')) {
  const hash = await scrypt(password, salt, 64);
  return { salt, hash: Buffer.from(hash).toString('hex') };
}

export async function createAccount({ name, email, password, workspace }) {
  const cleanName = name?.trim();
  const cleanEmail = email?.trim().toLowerCase();
  const cleanWorkspace = workspace?.trim();
  if (!cleanName || !cleanEmail || !password || !cleanWorkspace) throw Object.assign(new Error('Name, email, password and workspace are required.'), { status: 400 });
  if (!/^\S+@\S+\.\S+$/.test(cleanEmail)) throw Object.assign(new Error('Enter a valid email address.'), { status: 400 });
  if (password.length < 10) throw Object.assign(new Error('Use a password with at least 10 characters.'), { status: 400 });
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) throw Object.assign(new Error('Authentication is not configured. Set JWT_SECRET on the API server.'), { status: 503 });
  const { salt, hash } = await hashPassword(password);
  try {
    const user = await User.create({ name: cleanName, email: cleanEmail, passwordHash: `${salt}:${hash}`, workspace: cleanWorkspace });
    return { token: signToken(user._id), user: publicUser(user) };
  } catch (error) {
    if (error?.code === 11000) throw Object.assign(new Error('An account with this email already exists.'), { status: 409 });
    throw error;
  }
}

export async function authenticateAccount({ email, password }) {
  if (!email?.trim() || !password) throw Object.assign(new Error('Email and password are required.'), { status: 400 });
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) throw Object.assign(new Error('Authentication is not configured. Set JWT_SECRET on the API server.'), { status: 503 });
  const user = await User.findOne({ email: email.trim().toLowerCase(), active: true }).select('+passwordHash');
  if (!user) throw Object.assign(new Error('Email or password is incorrect.'), { status: 401 });
  const [salt, expectedHex] = user.passwordHash.split(':');
  const { hash } = await hashPassword(password, salt);
  const expected = Buffer.from(expectedHex, 'hex');
  const actual = Buffer.from(hash, 'hex');
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) throw Object.assign(new Error('Email or password is incorrect.'), { status: 401 });
  return { token: signToken(user._id), user: publicUser(user) };
}

export async function getAccount(userId) {
  const user = await User.findById(userId);
  if (!user || !user.active) throw Object.assign(new Error('Please sign in to continue.'), { status: 401 });
  return publicUser(user);
}
