import { useState } from 'react';

export default function AdminPage() {
  const [password, setPassword] = useState('');
  const [leads, setLeads] = useState<any[]>([]);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const res = await fetch('/api/get-leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });

      if (!res.ok) throw new Error('Invalid password');

      const data = await res.json();
      setLeads(data.leads);
      setIsAuthenticated(true);
    } catch (err) {
      setError('Incorrect password. Try again.');
    } finally {
      setLoading(false);
    }
  };

  if (!isAuthenticated) {
    return (
      <div style={{ padding: '4rem 2rem', maxWidth: '400px', margin: '0 auto', fontFamily: 'sans-serif' }}>
        <h2>Admin Login</h2>
        <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <input 
            type="password" 
            value={password} 
            onChange={(e) => setPassword(e.target.value)} 
            placeholder="Enter secret password"
            style={{ padding: '0.75rem', fontSize: '1rem' }}
          />
          <button type="submit" disabled={loading} style={{ padding: '0.75rem', cursor: 'pointer' }}>
            {loading ? 'Checking...' : 'View Leads'}
          </button>
          {error && <p style={{ color: 'red' }}>{error}</p>}
        </form>
      </div>
    );
  }

  return (
    <div style={{ padding: '2rem', fontFamily: 'sans-serif' }}>
      <h2>Lead Dashboard</h2>
      <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', marginTop: '2rem' }}>
        <thead>
          <tr style={{ borderBottom: '2px solid #333' }}>
            <th style={{ padding: '1rem 0' }}>Date</th>
            <th style={{ padding: '1rem 0' }}>Lead Data</th>
          </tr>
        </thead>
        <tbody>
          {leads.map((lead) => (
            <tr key={lead.id} style={{ borderBottom: '1px solid #ccc' }}>
              <td style={{ padding: '1rem 0', verticalAlign: 'top', width: '200px' }}>
                {new Date(lead.created_at).toLocaleString()}
              </td>
              <td style={{ padding: '1rem 0' }}>
                <pre style={{ background: '#f4f4f4', padding: '1rem', borderRadius: '4px', overflowX: 'auto' }}>
                  {JSON.stringify(lead.data, null, 2)}
                </pre>
              </td>
            </tr>
          ))}
          {leads.length === 0 && (
            <tr><td colSpan={2} style={{ padding: '2rem 0' }}>No leads yet.</td></tr>
          )}
        </tbody>
      </table>
    </div>
  );
}