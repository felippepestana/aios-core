#!/usr/bin/env node
/**
 * Anthropic File Upload
 * Envia um arquivo para a API Files (beta) da Anthropic e retorna o file ID.
 *
 * Uso:
 *   node scripts/anthropic-file-upload.js <caminho-do-arquivo> [mime-type]
 *   npm run upload:anthropic-file -- <caminho-do-arquivo> [mime-type]
 *
 * Requer ANTHROPIC_API_KEY no ambiente (ou .env na raiz do projeto).
 * O file ID retornado pode ser usado na Messages API (ex.: content com type file).
 */

const fs = require('fs');
const path = require('path');

const MIME_BY_EXT = {
  '.pdf': 'application/pdf',
  '.txt': 'text/plain',
  '.md': 'text/markdown',
  '.json': 'application/json',
  '.csv': 'text/csv',
  '.html': 'text/html',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
};

function getMimeType(filePath, explicitMime) {
  if (explicitMime) return explicitMime;
  const ext = path.extname(filePath).toLowerCase();
  return MIME_BY_EXT[ext] || 'application/octet-stream';
}

function loadEnv() {
  const envPath = path.join(process.cwd(), '.env');
  try {
    if (fs.existsSync(envPath)) {
      const content = fs.readFileSync(envPath, 'utf8');
      for (const line of content.split('\n')) {
        const m = line.match(/^\s*ANTHROPIC_API_KEY\s*=\s*(.+?)\s*$/);
        if (m && !process.env.ANTHROPIC_API_KEY) {
          process.env.ANTHROPIC_API_KEY = m[1].replace(/^["']|["']$/g, '').trim();
          break;
        }
      }
    }
  } catch (_) {
    // ignore
  }
}

async function main() {
  const filePath = process.argv[2];
  const mimeArg = process.argv[3];

  if (!filePath) {
    console.error('Uso: node scripts/anthropic-file-upload.js <caminho-do-arquivo> [mime-type]');
    console.error('Ex.: node scripts/anthropic-file-upload.js ./documento.pdf');
    console.error('     npm run upload:anthropic-file -- ./documento.pdf application/pdf');
    process.exit(1);
  }

  const resolved = path.resolve(process.cwd(), filePath);
  if (!fs.existsSync(resolved)) {
    console.error('Arquivo não encontrado:', resolved);
    process.exit(1);
  }

  loadEnv();
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    console.error('ANTHROPIC_API_KEY não definida. Defina no ambiente ou em .env na raiz do projeto.');
    process.exit(1);
  }

  let Anthropic;
  let toFile;
  try {
    const sdk = require('@anthropic-ai/sdk');
    Anthropic = sdk.default ?? sdk;
    toFile = sdk.toFile;
  } catch (e) {
    console.error('Dependência @anthropic-ai/sdk não encontrada. Execute: npm install');
    process.exit(1);
  }

  const client = new Anthropic({ apiKey });
  const mimeType = getMimeType(resolved, mimeArg);
  const filename = path.basename(resolved);

  try {
    const fileInput = toFile
      ? await toFile(fs.createReadStream(resolved), filename, { type: mimeType })
      : fs.createReadStream(resolved);
    const fileMetadata = await client.beta.files.upload(
      { file: fileInput },
      { betas: ['files-api-2025-04-14'] }
    );
    console.log('File ID:', fileMetadata.id);
    if (process.env.VERBOSE === 'true' || process.argv.includes('--verbose')) {
      console.log(JSON.stringify(fileMetadata, null, 2));
    }
  } catch (err) {
    console.error('Erro no upload:', err.message || err);
    if (err.status) console.error('Status:', err.status);
    process.exit(1);
  }
}

main();
