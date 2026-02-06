import fs from 'fs';
import csv from 'csv-parser';
import fetch from 'node-fetch';
import dotenv from 'dotenv';

dotenv.config();

/* ============== CONFIG ============== */

const INPUT_CSV = 'output.csv';
const OUTPUT_CSV = 'output_with_category.csv';

const ALLOWED_CATEGORIES = [
  'fun',
  'startups',
  'ideas',
  'designs',
  'games',
  'fashion_and_beauty',
  'portfolios',
  'information',
  'others'
];

/* ============== GROQ CATEGORY ============== */

async function generateCategory(description, tags) {
  const prompt = `
You are given a website description and tags.
Select EXACTLY ONE category from the list below that best matches the website.

DESCRIPTION:
${description}

TAGS:
${tags}

ALLOWED CATEGORIES (choose ONE only):
${ALLOWED_CATEGORIES.join(', ')}

Rules:
- Return ONLY one category
- Must match exactly from the list
- No explanations
- No extra text
`;

  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: 'llama-3.3-70b-versatile',
      temperature: 0,
      messages: [
        { role: 'system', content: 'You are a strict website classifier.' },
        { role: 'user', content: prompt },
      ],
    }),
  });

  if (!res.ok) {
    throw new Error(await res.text());
  }

  const data = await res.json();
  const raw = data.choices?.[0]?.message?.content || '';

  const category = raw.trim().toLowerCase();

  return ALLOWED_CATEGORIES.includes(category) ? category : 'others';
}

/* ============== MAIN PIPELINE ============== */

async function run() {
  const rows = [];

  fs.createReadStream(INPUT_CSV)
    .pipe(csv())
    .on('data', row => rows.push(row))
    .on('end', async () => {
      const out = fs.createWriteStream(OUTPUT_CSV);

      // write header
      const headers = [...Object.keys(rows[0]), 'Category'];
      out.write(headers.join(',') + '\n');

      for (const row of rows) {
        try {
          const category = await generateCategory(
            row.description || '',
            row.tags || ''
          );

          const values = headers.map(h =>
            `"${(row[h] || (h === 'Category' ? category : '')).replace(/"/g, '""')}"`
          );

          out.write(values.join(',') + '\n');

          console.log(`✔ Categorized: ${row.url} → ${category}`);
        } catch (err) {
          console.error(`❌ Failed: ${row.url}`, err.message);
        }
      }

      out.end();
      console.log('✅ CATEGORY CSV CREATED');
    });
}

run();
