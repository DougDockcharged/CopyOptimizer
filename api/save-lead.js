import { neon } from '@neondatabase/serverless';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  // Connect to the database using the new Neon variable
  const sql = neon(process.env.DATABASE_URL);

  try {
    await sql`
      INSERT INTO leads (data)
      VALUES (${JSON.stringify(req.body)})
    `;
    
    return res.status(200).json({ success: true });
  } catch (error) {
    console.error('Database Error:', error);
    return res.status(500).json({ error: 'Failed to save lead' });
  }
}