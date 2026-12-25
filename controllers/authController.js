import { authenticateAccount, createAccount, getAccount } from '../services/authService.js';

export async function register(req, res, next) {
  try { res.status(201).json(await createAccount(req.body || {})); } catch (error) { next(error); }
}

export async function login(req, res, next) {
  try { res.json(await authenticateAccount(req.body || {})); } catch (error) { next(error); }
}

export async function me(req, res, next) {
  try { res.json({ user: await getAccount(req.userId) }); } catch (error) { next(error); }
}
