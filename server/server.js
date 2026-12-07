require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

function calculateSettlements(members, expenses) {
  const names = members.map(m => typeof m === 'string' ? m : m.name);
  const paid = {};
  names.forEach(n => paid[n] = 0);
  let total = 0;
  expenses.forEach(e => {
    const amt = Number(e.amount) || 0;
    total += amt;
    const payer = typeof e.paidBy === 'string' ? e.paidBy : e.paidBy?.name;
    if (paid[payer] !== undefined) paid[payer] += amt;
  });
  if (total === 0 || names.length === 0) return { total: 0, share: 0, balances: [], payments: [] };
  const share = Math.round((total / names.length) * 100) / 100;
  let balances = names.map(name => ({ userId: name, name, balance: Math.round((paid[name] - share) * 100) / 100 }));
  let debtors = balances.filter(b => b.balance < -0.01).sort((a,b) => a.balance - b.balance);
  let creditors = balances.filter(b => b.balance > 0.01).sort((a,b) => b.balance - a.balance);
  let payments = []; let i = 0, j = 0;
  while (i < debtors.length && j < creditors.length) {
    let d = debtors[i], c = creditors[j];
    let amt = Math.round(Math.min(-d.balance, c.balance) * 100) / 100;
    if (amt < 0.01) break;
    payments.push({ from: d.name, fromName: d.name, to: c.name, toName: c.name, amount: amt });
    d.balance = Math.round((d.balance + amt) * 100) / 100;
    c.balance = Math.round((c.balance - amt) * 100) / 100;
    if (Math.abs(d.balance) < 0.01) i++;
    if (Math.abs(c.balance) < 0.01) j++;
  }
  return { total, share, balances, payments };
}

const app = express();
app.use(cors({
  origin: process.env.CLIENT_URL || 'http://localhost:5173',
  credentials: true
}));
app.use(express.json());

mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log('MongoDB Connected'))
  .catch(err => console.log(err));

const User = mongoose.model('User', new mongoose.Schema({
  name: String,
  email: { type: String, unique: true },
  password: String
}));

const Group = mongoose.model('Group', new mongoose.Schema({
  name: String,
  members: [String],
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true }));

const Expense = mongoose.model('Expense', new mongoose.Schema({
  group: { type: mongoose.Schema.Types.ObjectId, ref: 'Group' },
  description: String,
  amount: Number,
  paidBy: String,
  date: { type: Date, default: Date.now }
}));

const auth = (req, res, next) => {
  const token = req.headers.authorization?.split(" ")[1];
  if (!token) return res.status(401).json({ message: "Login karo pehle" });
  try { req.user = jwt.verify(token, process.env.JWT_SECRET); next(); }
  catch { return res.status(401).json({ message: "Token kharab hai" }); }
};

app.get('/api/health', (req, res) => res.json({ status: 'ok' }));
app.get('/', (req, res) => res.json({ message: 'SplitEasy API running' }));

app.post('/api/auth/register', async (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email || !password) return res.status(400).json({ message: "Sab bharo" });
  if (await User.findOne({ email })) return res.status(400).json({ message: "Email pehle se hai" });
  const hashed = await bcrypt.hash(password, 10);
  const user = await new User({ name, email, password: hashed }).save();
  const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: "7d" });
  res.json({ token, user: { name: user.name, email: user.email } });
});

app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email });
  if (!user || !(await bcrypt.compare(password, user.password))) return res.status(400).json({ message: "Email ya password galat" });
  const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: "7d" });
  res.json({ token, user: { name: user.name, email: user.email } });
});

app.get('/api/auth/me', auth, async (req, res) => {
  res.json(await User.findById(req.user.id).select("-password"));
});

app.get('/api/groups', auth, async (req, res) => {
  res.json(await Group.find({ owner: req.user.id }).sort({ createdAt: -1 }));
});

app.post('/api/groups', auth, async (req, res) => {
  const { name, members } = req.body;
  if (!name || !name.trim()) return res.status(400).json({ message: "Group naam chahiye" });
  if (!members || members.length < 2 || members.length > 6) return res.status(400).json({ message: "Group me 2 se 6 members chahiye" });
  const g = await new Group({ name: name.trim(), members, owner: req.user.id }).save();
  res.status(201).json(g);
});

app.delete('/api/groups/:id', auth, async (req, res) => {
  const g = await Group.findOne({ _id: req.params.id, owner: req.user.id });
  if (!g) return res.status(404).json({ message: "Group nahi mila" });
  await Expense.deleteMany({ group: g._id });
  await g.deleteOne();
  res.json({ ok: true });
});

app.get('/api/groups/:id/expenses', auth, async (req, res) => {
  const g = await Group.findOne({ _id: req.params.id, owner: req.user.id });
  if (!g) return res.status(404).json({ message: "Group nahi mila" });
  res.json(await Expense.find({ group: g._id }).sort({ date: -1 }));
});

app.post('/api/groups/:id/expenses', auth, async (req, res) => {
  const g = await Group.findOne({ _id: req.params.id, owner: req.user.id });
  if (!g) return res.status(404).json({ message: "Group nahi mila" });
  const { description, amount, paidBy } = req.body;
  if (!description || !description.trim()) return res.status(400).json({ message: "Description chahiye" });
  if (!amount || amount <= 0) return res.status(400).json({ message: "Amount 0 se bada hona chahiye" });
  if (!g.members.includes(paidBy)) return res.status(400).json({ message: "PaidBy group member hona chahiye" });
  const e = await new Expense({ group: g._id, description: description.trim(), amount, paidBy }).save();
  res.status(201).json(e);
});

app.put('/api/groups/:id/expenses/:expenseId', auth, async (req, res) => {
  const g = await Group.findOne({ _id: req.params.id, owner: req.user.id });
  if (!g) return res.status(404).json({ message: "Group nahi mila" });
  if (req.body.amount !== undefined && req.body.amount <= 0) return res.status(400).json({ message: "Amount 0 se bada hona chahiye" });
  if (req.body.paidBy && !g.members.includes(req.body.paidBy)) return res.status(400).json({ message: "PaidBy group member hona chahiye" });
  const updated = await Expense.findOneAndUpdate({ _id: req.params.expenseId, group: g._id }, req.body, { new: true });
  if (!updated) return res.status(404).json({ message: "Expense nahi mila" });
  res.json(updated);
});

app.delete('/api/groups/:id/expenses/:expenseId', auth, async (req, res) => {
  const g = await Group.findOne({ _id: req.params.id, owner: req.user.id });
  if (!g) return res.status(404).json({ message: "Group nahi mila" });
  await Expense.findOneAndDelete({ _id: req.params.expenseId, group: g._id });
  res.json({ ok: true });
});

app.get('/api/groups/:id/settlements', auth, async (req, res) => {
  try {
    const g = await Group.findOne({ _id: req.params.id, owner: req.user.id });
    if (!g) return res.status(404).json({ message: "Group nahi mila" });
    const expenses = await Expense.find({ group: g._id });
    res.json(calculateSettlements(g.members, expenses));
  } catch (e) {
    res.status(500).json({ message: "Server error" });
  }
});

app.listen(process.env.PORT || 5000, () => console.log('Server running on ' + (process.env.PORT || 5000)));

module.exports = { calculateSettlements };