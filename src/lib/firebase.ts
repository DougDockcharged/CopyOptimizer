// src/lib/firebase.ts
import { ProductData } from '../types';

// We will update this later to call your new Vercel API
export async function saveLead(data: ProductData) {
  try {
    const response = await fetch('/api/save-lead', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });

    if (!response.ok) {
      throw new Error('Failed to save lead');
    }
  } catch (error) {
    console.error('Error saving lead:', error);
    throw error;
  }
}