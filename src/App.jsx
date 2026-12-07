import { useState, useEffect } from "react";
const API = "https://spliteasy-backend-ram.onrender.com/api";

const authHeader = () => ({ "Content-Type": "application/json", Authorization: "Bearer " + localStorage.getItem("token") });

function calcLocal(members, expenses) {
  const paid = {}; members.forEach(m => paid[m] = 0);
  let total = 0;
  expenses.forEach(e => { const amt = Number(e.amount) || 0; total += amt; if (paid[e.paidBy] !== undefined) paid[e.paidBy] += amt; });
  if (total === 0 || members.length === 0) return { total: 0, share: 0, payments: [] };
  const share = Math.round((total / members.length) * 100) / 100;
  let balances = members.map(name => ({ name, balance: Math.round((paid[name] - share) * 100) / 100 }));
  let debtors = balances.filter(b => b.balance < -0.01).sort((a,b) => a.balance - b.balance);
  let creditors = balances.filter(b => b.balance > 0.01).sort((a,b) => b.balance - a.balance);
  let payments = []; let i = 0, j = 0;
  while (i < debtors.length && j < creditors.length) {
    let d = debtors[i], c = creditors[j];
    let amt = Math.round(Math.min(-d.balance, c.balance) * 100) / 100;
    if (amt < 0.01) break;
    payments.push({ fromName: d.name, toName: c.name, amount: amt });
    d.balance = Math.round((d.balance + amt) * 100) / 100;
    c.balance = Math.round((c.balance - amt) * 100) / 100;
    if (Math.abs(d.balance) < 0.01) i++;
    if (Math.abs(c.balance) < 0.01) j++;
  }
  return { total, share, payments };
}

function App() {
  const [user, setUser] = useState(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [isLogin, setIsLogin] = useState(true);
  const [groups, setGroups] = useState([]);
  const [selectedGroup, setSelectedGroup] = useState(null);
  const [groupName, setGroupName] = useState("");
  const [memberInput, setMemberInput] = useState("");
  const [members, setMembers] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [desc, setDesc] = useState("");
  const [amount, setAmount] = useState("");
  const [paidBy, setPaidBy] = useState("");
  const [editId, setEditId] = useState(null);
  const [settle, setSettle] = useState(null);

  const logout = () => {
    localStorage.removeItem("token");
    setUser(null);
    setSelectedGroup(null);
    setGroups([]);
    setExpenses([]);
    setSettle(null);
  };

  const loadGroups = async () => {
    const res = await fetch(`${API}/groups`, { headers: authHeader() });
    if (res.status === 401) return logout();
    if (res.ok) setGroups(await res.json());
  };

  const loadExpenses = async (gid, membersList) => {
    const res = await fetch(`${API}/groups/${gid}/expenses`, { headers: authHeader() });
    if (res.status === 401) return logout();
    if (res.ok) {
      const data = await res.json();
      setExpenses(data);
      // PEHLE LOCAL SE TURANT DIKHA DO - BACKEND KA WAIT MAT KARO
      const mem = membersList || selectedGroup?.members || [];
      if (mem.length > 0) setSettle(calcLocal(mem, data));
      // PHIR BACKEND SE TRY KARO, AGAR AAYA TO UPDATE KAR DO
      try {
        const s = await fetch(`${API}/groups/${gid}/settlements`, { headers: authHeader() });
        if (s.ok) setSettle(await s.json());
      } catch {}
    }
  };

  useEffect(() => {
    if (localStorage.getItem("token")) {
      fetch(`${API}/auth/me`, { headers: authHeader() }).then(async r => {
        if (r.ok) { setUser(await r.json()); loadGroups(); }
        else { localStorage.removeItem("token"); setUser(null); }
      });
    }
  }, []);

  const doAuth = async () => {
    const url = isLogin ? `${API}/auth/login` : `${API}/auth/register`;
    const body = isLogin ? { email, password } : { name, email, password };
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = await res.json();
    if (!res.ok) return alert(data.message);
    localStorage.setItem("token", data.token);
    setUser(data.user); loadGroups();
  };

  const createGroup = async () => {
    if (!groupName || members.length < 2) return alert("Group naam + 2 se 6 members chahiye");
    const res = await fetch(`${API}/groups`, { method: "POST", headers: authHeader(), body: JSON.stringify({ name: groupName, members }) });
    if (res.status === 401) return logout();
    const data = await res.json();
    if (!res.ok) return alert(data.message);
    setGroupName(""); setMembers([]); loadGroups();
  };

  const openGroup = (g) => { setSelectedGroup(g); setPaidBy(g.members[0]); setSettle(calcLocal(g.members, [])); loadExpenses(g._id, g.members); };

  const addExpense = async () => {
    const url = editId ? `${API}/groups/${selectedGroup._id}/expenses/${editId}` : `${API}/groups/${selectedGroup._id}/expenses`;
    const res = await fetch(url, { method: editId ? "PUT" : "POST", headers: authHeader(), body: JSON.stringify({ description: desc, amount: Number(amount), paidBy }) });
    if (res.status === 401) return logout();
    const data = await res.json();
    if (!res.ok) return alert(data.message);
    setDesc(""); setAmount(""); setEditId(null); loadExpenses(selectedGroup._id, selectedGroup.members);
  };

  if (!user) return (
    <div style={{ minHeight: "100vh", background: "linear-gradient(135deg,#667eea,#764ba2)", display: "flex", alignItems: "center", justifyContent: "center", padding: 15, fontFamily: "sans-serif" }}>
      <div style={{ background: "white", borderRadius: 20, padding: 25, width: "100%", maxWidth: 400 }}>
        <h1 style={{ textAlign: "center" }}>💸 SplitEasy</h1>
        <p style={{ textAlign: "center", color: "#666" }}>{isLogin ? "Login karo" : "Naya account banao"}</p>
        {!isLogin && <input value={name} onChange={e => setName(e.target.value)} placeholder="Naam" style={{ width: "100%", padding: 12, marginBottom: 10, borderRadius: 12, border: "2px solid #eee", boxSizing: "border-box" }} />}
        <input value={email} onChange={e => setEmail(e.target.value)} placeholder="Email" style={{ width: "100%", padding: 12, marginBottom: 10, borderRadius: 12, border: "2px solid #eee", boxSizing: "border-box" }} />
        <input type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Password" style={{ width: "100%", padding: 12, marginBottom: 12, borderRadius: 12, border: "2px solid #eee", boxSizing: "border-box" }} />
        <button onClick={doAuth} style={{ width: "100%", padding: 14, background: "#111", color: "white", border: "none", borderRadius: 12, fontWeight: 800 }}>{isLogin ? "Login" : "Register"}</button>
        <p onClick={() => setIsLogin(!isLogin)} style={{ textAlign: "center", color: "#7c3aed", cursor: "pointer", fontWeight: 700 }}>{isLogin ? "Account nahi hai? Register karo" : "Pehle se account hai? Login karo"}</p>
      </div>
    </div>
  );

  if (!selectedGroup) return (
    <div style={{ minHeight: "100vh", background: "linear-gradient(135deg,#667eea,#764ba2)", padding: 20, fontFamily: "sans-serif" }}>
      <div style={{ maxWidth: 620, margin: "auto" }}>
        <div style={{ display: "flex", justifyContent: "space-between", color: "white", alignItems: "center" }}><h2>Hi, {user.name} 👋</h2><button onClick={logout} style={{ padding: "8px 14px", borderRadius: 10, border: "none", cursor: "pointer" }}>Logout</button></div>
        <div style={{ background: "white", borderRadius: 20, padding: 20, marginBottom: 20 }}>
          <h3>➕ Naya Group</h3>
          <input value={groupName} onChange={e => setGroupName(e.target.value)} placeholder="Group naam - Goa Trip" style={{ width: "100%", padding: 12, borderRadius: 12, border: "2px solid #eee", marginBottom: 10, boxSizing: "border-box" }} />
          <div style={{ display: "flex", gap: 10 }}>
            <input value={memberInput} onChange={e => setMemberInput(e.target.value)} placeholder="Member naam" style={{ flex: 1, padding: 12, borderRadius: 12, border: "2px solid #eee" }} />
            <button onClick={() => { if (memberInput.trim() && members.length < 6) { setMembers([...members, memberInput.trim()]); setMemberInput(""); } }} style={{ padding: "12px 16px", background: "#111", color: "white", border: "none", borderRadius: 12 }}>+ Add</button>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 12 }}>{members.map((m, i) => <span key={i} style={{ background: "#ede9fe", padding: "6px 12px", borderRadius: 20 }}>{m} <b onClick={() => setMembers(members.filter((_, x) => x !== i))} style={{ cursor: "pointer", color: "red" }}>✕</b></span>)}</div>
          <p style={{ fontSize: 13, color: "#888" }}>{members.length}/6 members - kam se kam 2 chahiye</p>
          <button onClick={createGroup} style={{ width: "100%", padding: 14, background: "linear-gradient(90deg,#16a34a,#22c55e)", color: "white", border: "none", borderRadius: 12, fontWeight: 800 }}>Group Banao</button>
        </div>
        <div style={{ background: "white", borderRadius: 20, padding: 20 }}>
          <h3>📁 Mere Groups ({groups.length})</h3>
          {groups.length === 0 && <p style={{ color: "#999" }}>Koi group nahi hai, upar se banao 👆</p>}
          {groups.map(g => (
            <div key={g._id} onClick={() => openGroup(g)} style={{ padding: 14, background: "#f9fafb", borderRadius: 12, marginBottom: 8, cursor: "pointer", display: "flex", justifyContent: "space-between" }}>
              <div><b>{g.name}</b><div style={{ fontSize: 13, color: "#888" }}>{g.members.join(", ")}</div></div>
              <button onClick={async (e) => { e.stopPropagation(); if (window.confirm("Group delete karu?")) { const r = await fetch(`${API}/groups/${g._id}`, { method: "DELETE", headers: authHeader() }); if (r.status === 401) return logout(); loadGroups(); } }} style={{ border: "none", background: "#fee2e2", color: "red", padding: "6px 10px", borderRadius: 8, cursor: "pointer" }}>🗑️</button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );

  const total = expenses.reduce((s, e) => s + e.amount, 0);
  const perPerson = selectedGroup.members.length ? total / selectedGroup.members.length : 0;
  const balances = selectedGroup.members.map(m => {
    const paid = expenses.filter(e => e.paidBy === m).reduce((s, e) => s + e.amount, 0);
    return { name: m, paid, balance: paid - perPerson };
  });

  return (
    <div style={{ minHeight: "100vh", background: "linear-gradient(135deg,#667eea,#764ba2)", padding: 20, fontFamily: "sans-serif" }}>
      <div style={{ maxWidth: 620, margin: "auto" }}>
        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 12 }}>
          <button onClick={() => setSelectedGroup(null)} style={{ background: "white", border: "none", padding: "8px 14px", borderRadius: 10, cursor: "pointer" }}>⬅ Back to Groups</button>
          <button onClick={logout} style={{ background: "white", border: "none", padding: "8px 14px", borderRadius: 10, cursor: "pointer" }}>Logout</button>
        </div>
        <div style={{ background: "white", borderRadius: 20, padding: 20, display: "flex", justifyContent: "space-between", marginBottom: 20 }}>
          <div><p style={{ margin: 0, color: "#888", fontSize: 13 }}>GROUP</p><h2 style={{ margin: "5px 0 0" }}>{selectedGroup.name}</h2><p style={{ margin: 0, fontSize: 13, color: "#888" }}>{selectedGroup.members.join(", ")}</p></div>
          <div style={{ textAlign: "right" }}><p style={{ margin: 0, color: "#888", fontSize: 13 }}>TOTAL</p><h2 style={{ margin: "5px 0 0" }}>₹{total}</h2><p style={{ margin: 0, fontSize: 13 }}>Per Person: ₹{perPerson.toFixed(0)}</p></div>
        </div>
        <div style={{ background: "white", borderRadius: 20, padding: 20, marginBottom: 20 }}>
          <h3>🧾 {editId ? "Edit Kharcha" : "Naya Kharcha"}</h3>
          <input value={desc} onChange={e => setDesc(e.target.value)} placeholder="Kya kharcha? Dinner..." style={{ width: "100%", padding: 12, borderRadius: 12, border: "2px solid #eee", marginBottom: 10, boxSizing: "border-box" }} />
          <input type="number" value={amount} onChange={e => setAmount(e.target.value)} placeholder="Amount" style={{ width: "100%", padding: 12, borderRadius: 12, border: "2px solid #eee", marginBottom: 10, boxSizing: "border-box" }} />
          <select value={paidBy} onChange={e => setPaidBy(e.target.value)} style={{ width: "100%", padding: 12, borderRadius: 12, border: "2px solid #eee", marginBottom: 12, boxSizing: "border-box" }}>
            {selectedGroup.members.map(m => <option key={m} value={m}>{m} ne diya</option>)}
          </select>
          <button onClick={addExpense} style={{ width: "100%", padding: 14, background: "#16a34a", color: "white", border: "none", borderRadius: 12, fontWeight: 800 }}>{editId ? "Update Karo" : "+ Expense Add Karo"}</button>
          {editId && <button onClick={() => { setEditId(null); setDesc(""); setAmount(""); }} style={{ width: "100%", padding: 10, marginTop: 8, background: "#eee", border: "none", borderRadius: 12 }}>Cancel</button>}
        </div>
        <div style={{ background: "white", borderRadius: 20, padding: 20, marginBottom: 20 }}>
          <h3>📋 Kharcha ({expenses.length})</h3>
          {expenses.map(e => (
            <div key={e._id} style={{ display: "flex", justifyContent: "space-between", padding: 12, background: "#f9fafb", borderRadius: 12, marginBottom: 8 }}>
              <div><b>{e.description}</b><div style={{ fontSize: 13, color: "#888" }}>{e.paidBy} ne diya</div></div>
              <div><b>₹{e.amount}</b> <button onClick={() => { setEditId(e._id); setDesc(e.description); setAmount(e.amount); setPaidBy(e.paidBy); }} style={{ border: "none", background: "#dbeafe", padding: "6px 10px", borderRadius: 8 }}>✏️</button> <button onClick={async () => { const r = await fetch(`${API}/groups/${selectedGroup._id}/expenses/${e._id}`, { method: "DELETE", headers: authHeader() }); if (r.status === 401) return logout(); loadExpenses(selectedGroup._id, selectedGroup.members); }} style={{ border: "none", background: "#fee2e2", padding: "6px 10px", borderRadius: 8 }}>🗑️</button></div>
            </div>
          ))}
        </div>
        <div style={{ background: "white", borderRadius: 20, padding: 20, marginBottom: 20 }}>
          <h3>⚖️ Hisab</h3>
          {balances.map(b => (
            <div key={b.name} style={{ display: "flex", justifyContent: "space-between", padding: 12, background: b.balance >= 0 ? "#f0fdf4" : "#fef2f2", borderRadius: 12, marginBottom: 8 }}>
              <b>{b.name} <span style={{ fontWeight: 400, fontSize: 13 }}>Diya: ₹{b.paid}</span></b>
              <span style={{ color: b.balance >= 0 ? "#16a34a" : "#dc2626", fontWeight: 800 }}>{b.balance === 0 ? "Barabar ✅" : b.balance > 0 ? `+ ₹${b.balance.toFixed(0)} Milega` : `- ₹${Math.abs(b.balance).toFixed(0)} Dena hai`}</span>
            </div>
          ))}
        </div>
        <div style={{ background: "#fffbeb", border: "2px solid #f59e0b", borderRadius: 20, padding: 20 }}>
          <h3>💰 Settle Up</h3>
          {!settle && <p>Loading...</p>}
          {settle && (
            <>
              <p style={{ fontSize: 13, color: "#666" }}>Total: ₹{settle.total} | Har ek ka share: ₹{settle.share}</p>
              {settle.payments.length === 0
                ? <p style={{ background: "#dcfce7", padding: 12, borderRadius: 12, fontWeight: 700 }}>🎉 All settled! Kisi ko kuch nahi dena hai.</p>
                : settle.payments.map((p, i) => (
                  <div key={i} style={{ display: "flex", justifyContent: "space-between", padding: 12, background: "white", borderRadius: 12, marginBottom: 8 }}>
                    <span><b>{p.fromName}</b> pays <b>{p.toName}</b></span>
                    <b style={{ color: "#d97706" }}>₹{p.amount}</b>
                  </div>
                ))
              }
            </>
          )}
        </div>
      </div>
    </div>
  );
}
export default App;