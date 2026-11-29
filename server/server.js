const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
require('dotenv').config();

const app = express();
app.use(cors());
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

app.listen(process.env.PORT || 5000, () => console.log('Server running on ' + (process.env.PORT || 5000)));