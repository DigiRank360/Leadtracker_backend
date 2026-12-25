import { addLead, editLead, listLeads, receiveWebhook, removeLead } from '../services/leadService.js';

export async function getLeads(req, res, next) {
  try { res.json(await listLeads(req.userId, req.query)); } catch (error) { next(error); }
}

export async function createLead(req, res, next) {
  try { res.status(201).json(await addLead(req.userId, req.body)); } catch (error) { if (error.lead) { error.responseData = { lead: error.lead }; error.status = 409; } next(error); }
}

export async function updateLead(req, res, next) {
  try { res.json(await editLead(req.userId, req.params.id, req.body)); } catch (error) { next(error); }
}

export async function deleteLead(req, res, next) {
  try { res.json(await removeLead(req.userId, req.params.id)); } catch (error) { next(error); }
}

export async function webhookLead(req, res, next) {
  try { const result = await receiveWebhook(req.params.source, req.body); res.status(result.accepted ? 202 : 200).json(result); } catch (error) { next(error); }
}
