import Lead from '../models/Lead.js';

const demoLeads = [
  { name: 'Rahul Sharma', phone: '9876543210', email: 'rahul@example.com', source: 'Meta', status: 'Hot', assignedTo: 'Aman', campaign: 'Data Analytics', createdAt: 'Today' },
  { name: 'Priya Verma', phone: '9123456780', source: 'WhatsApp', status: 'New', assignedTo: 'Ravi', campaign: 'Organic', createdAt: 'Today' },
];

export async function listLeads(userId, query = {}) {
  if (!Lead.db?.readyState) return demoLeads;
  const filter = { userId };
  if (query.source) filter.source = query.source;
  if (query.status) filter.status = query.status;
  if (query.q) filter.$or = [{ name: { $regex: query.q, $options: 'i' } }, { phone: { $regex: query.q, $options: 'i' } }, { email: { $regex: query.q, $options: 'i' } }];
  return Lead.find(filter).sort({ createdAt: -1 });
}

export async function addLead(userId, input = {}) {
  if (!Lead.db?.readyState) throw Object.assign(new Error('Database not connected'), { status: 503 });
  const existing = input.phone ? await Lead.findOne({ userId, phone: input.phone }) : null;
  if (existing) throw Object.assign(new Error('Duplicate phone number'), { status: 409, lead: existing });
  return Lead.create({ ...input, userId });
}

export async function editLead(userId, id, updates) {
  const lead = await Lead.findOneAndUpdate({ _id: id, userId }, updates, { new: true, runValidators: true });
  if (!lead) throw Object.assign(new Error('Lead not found'), { status: 404 });
  return lead;
}

export async function removeLead(userId, id) {
  const lead = await Lead.findOneAndDelete({ _id: id, userId });
  if (!lead) throw Object.assign(new Error('Lead not found'), { status: 404 });
  return { message: 'Lead deleted' };
}

export async function receiveWebhook(source, payload = {}) {
  const normalized = { name: payload.name || payload.full_name || 'Unknown', phone: payload.phone || payload.phone_number, email: payload.email, source: source || 'API', campaign: payload.campaign || payload.campaign_name, sourceData: payload };
  if (!Lead.db?.readyState) return { accepted: true, message: 'Webhook received; database not connected', normalized };
  throw Object.assign(new Error('Connect a workspace webhook key before using inbound lead capture.'), { status: 400 });
}
