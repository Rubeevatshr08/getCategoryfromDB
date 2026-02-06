import fs from 'fs';
import csv from 'csv-parser';
import fetch from 'node-fetch';
import dotenv from 'dotenv';

dotenv.config();

/* ============== CONFIG ============== */

const INPUT_CSV = 'output_with_category.csv';
const OUTPUT_CSV = 'output_with_author.csv';

/* ============== EXA AUTHOR ============== */

async function extractAuthorWithExa(url) {
  try {
    const res = await fetch('https://api.exa.ai/contents', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': process.env.EXA_API_KEY,
      },
      body: JSON.stringify({
        urls: [url],
        text: { max_characters: 2000 },
      }),
    });

    if (!res.ok) return '';

    const data = await res.json();
    const result = data.results?.[0];
    if (!result) return '';

    const text = `${result.text || ''} ${result.summary || ''}`;

    // 1️⃣ Explicit author
    if (result.author) {
      return result.author;
    }

    // 2️⃣ Email
    const emailMatch = text.match(
      /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-z]{2,}/
    );
    if (emailMatch) {
      return emailMatch[0];
    }

    // 3️⃣ "By John Doe"
    const byMatch = text.match(
      /(By|Author|Written by)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2})/
    );
    if (byMatch) {
      return byMatch[2];
    }

    return '';
  } catch {
    return '';
  }
}

/* ============== MAIN PIPELINE ============== */

async function run() {
  const rows = [];

  fs.createReadStream(INPUT_CSV)
    .pipe(csv())
    .on('data', row => rows.push(row))
    .on('end', async () => {
      const out = fs.createWriteStream(OUTPUT_CSV);

      const hasAuthorColumn = Object.keys(rows[0]).includes('Author');
      const headers = hasAuthorColumn
        ? Object.keys(rows[0])
        : [...Object.keys(rows[0]), 'Author'];

      out.write(headers.join(',') + '\n');

      for (const row of rows) {
        let author = row.Author?.trim() || '';

        // ✅ SKIP if author already exists
        if (author) {
          console.log(`⏭️ Skipped (author exists): ${row.url}`);
        } else {
          console.log(`🔍 Finding author: ${row.url}`);
          author = await extractAuthorWithExa(row.url);
        }

        const values = headers.map(h =>
          `"${(h === 'Author' ? author : row[h] || '').replace(/"/g, '""')}"`
        );

        out.write(values.join(',') + '\n');
      }

      out.end();
      console.log('✅ AUTHOR COLUMN UPDATED (COST OPTIMIZED)');
    });
}

run();
