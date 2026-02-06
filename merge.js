import fs from "fs";
import csv from "csv-parser";
import { createObjectCsvWriter } from "csv-writer";


const INPUT_FILE = "input.csv";
const ENRICH_FILE = "output_with_author.csv";
const OUTPUT_FILE = "input_filled.csv";

const enrichMap = {};

// 1️⃣ Load enrichment CSV into memory (keyed by URL)
fs.createReadStream(ENRICH_FILE)
  .pipe(csv())
  .on("data", (row) => {
    if (row.url) {
      enrichMap[row.url.trim()] = {
        description: row.description?.trim(),
        tags: row.tags?.trim(),
        author: row.Author?.trim(),
        category: row.Category?.trim(),
      };
    }
  })
  .on("end", () => {
    const inputRows = [];

    // 2️⃣ Read input.csv
    fs.createReadStream(INPUT_FILE)
      .pipe(csv())
      .on("data", (row) => {
        const url = row.url?.trim();
        const enrich = enrichMap[url];

        if (enrich) {
          // Fill ONLY if empty
          if (!row.description && enrich.description)
            row.description = enrich.description;

          if (!row.tags && enrich.tags)
            row.tags = enrich.tags;

          if (!row.author && enrich.author)
            row.author = enrich.author;

          if (!row.category && enrich.category)
            row.category = enrich.category;
        }

        inputRows.push(row);
      })
      .on("end", () => {
        // 3️⃣ Write final CSV
        const headers = Object.keys(inputRows[0]).map((key) => ({
          id: key,
          title: key,
        }));

        const writer = createObjectCsvWriter({
          path: OUTPUT_FILE,
          header: headers,
        });

        writer.writeRecords(inputRows).then(() => {
          console.log("✅ Missing fields filled successfully!");
          console.log(`📄 Output file: ${OUTPUT_FILE}`);
        });
      });
  });
