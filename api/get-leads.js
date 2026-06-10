import { neon } from '@neondatabase/serverless';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { password } = req.body;

  if (password !== process.env.ADMIN_PASSWORD) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const sql = neon(process.env.DATABASE_URL);

  try {
    const rows = await sql`SELECT * FROM leads ORDER BY created_at DESC`;
    return res.status(200).json({ leads: rows });
  } catch (error) {
    console.error('Database Error:', error);
    return res.status(500).json({ error: 'Failed to fetch leads' });
  }
}