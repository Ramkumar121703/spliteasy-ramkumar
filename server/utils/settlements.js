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
module.exports = { calculateSettlements };