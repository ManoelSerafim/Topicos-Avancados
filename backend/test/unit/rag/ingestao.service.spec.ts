import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import {
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  stat,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname, join, basename } from 'node:path';

interface DocumentoCatalogado {
  id: string;
  titulo: string;
  origem: string;
  extensao: '.txt' | '.md';
  checksum: string;
  processadoEm: string;
  quantidadeTrechos: number;
}

interface TrechoDocumento {
  id: string;
  documentoId: string;
  ordem: number;
  texto: string;
  origem: string;
  titulo: string;
}

interface ResultadoIngestao {
  documentosProcessados: number;
  documentosIgnorados: number;
  trechosGerados: number;
  erros: string[];
}

const LIMITE_TRECHO = 1200;
const EXTENSOES_SUPORTADAS = new Set(['.txt', '.md']);

function fatiarTexto(textoNormalizado: string): string[] {
  const paragrafos = textoNormalizado
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  const trechos: string[] = [];

  for (const paragrafo of paragrafos) {
    if (paragrafo.length <= LIMITE_TRECHO) {
      trechos.push(paragrafo);
      continue;
    }

    for (let i = 0; i < paragrafo.length; i += LIMITE_TRECHO) {
      trechos.push(paragrafo.slice(i, i + LIMITE_TRECHO));
    }
  }

  return trechos;
}

async function executarIngestaoRagContrato(
  sourceDir: string,
  outputDir: string,
): Promise<ResultadoIngestao> {
  let entradas: string[];
  try {
    const info = await stat(sourceDir);
    if (!info.isDirectory()) {
      return {
        documentosProcessados: 0,
        documentosIgnorados: 0,
        trechosGerados: 0,
        erros: ['Diretório de origem da base de conhecimento inválido.'],
      };
    }
    entradas = await readdir(sourceDir);
  } catch {
    return {
      documentosProcessados: 0,
      documentosIgnorados: 0,
      trechosGerados: 0,
      erros: ['Diretório de origem da base de conhecimento indisponível.'],
    };
  }

  await mkdir(outputDir, { recursive: true });
  const docsPath = join(outputDir, 'documentos.json');
  const trechosPath = join(outputDir, 'trechos.jsonl');

  let anteriores: DocumentoCatalogado[] = [];
  if (existsSync(docsPath)) {
    const raw = await readFile(docsPath, 'utf8');
    anteriores = JSON.parse(raw) as DocumentoCatalogado[];
  }

  const checksumsAnteriores = new Map(
    anteriores.map((doc) => [doc.origem, doc.checksum]),
  );

  const documentos: DocumentoCatalogado[] = [];
  const trechos: TrechoDocumento[] = [];
  const erros: string[] = [];
  let documentosProcessados = 0;
  let documentosIgnorados = 0;

  for (const nomeArquivo of entradas.sort()) {
    const ext = extname(nomeArquivo).toLowerCase();
    if (!EXTENSOES_SUPORTADAS.has(ext)) {
      documentosIgnorados += 1;
      continue;
    }

    const caminhoCompleto = join(sourceDir, nomeArquivo);
    let conteudoBruto: string;
    try {
      conteudoBruto = await readFile(caminhoCompleto, 'utf8');
    } catch {
      erros.push(`Falha ao ler o documento "${nomeArquivo}".`);
      continue;
    }

    const normalizado = conteudoBruto
      .replace(/\r\n/g, '\n')
      .replace(/[ \t]+/g, ' ')
      .trim();

    if (!normalizado) {
      documentosIgnorados += 1;
      continue;
    }

    const checksum = createHash('sha256').update(normalizado).digest('hex');
    const titulo = basename(nomeArquivo, ext);
    const docId = checksum.slice(0, 16);

    if (checksumsAnteriores.get(nomeArquivo) === checksum) {
      const existente = anteriores.find((d) => d.origem === nomeArquivo);
      if (existente) {
        documentos.push(existente);
      }
      documentosIgnorados += 1;
      continue;
    }

    const partes = fatiarTexto(normalizado);
    partes.forEach((parte, indice) => {
      trechos.push({
        id: `${docId}-${indice + 1}`,
        documentoId: docId,
        ordem: indice + 1,
        texto: parte,
        origem: nomeArquivo,
        titulo,
      });
    });

    documentos.push({
      id: docId,
      titulo,
      origem: nomeArquivo,
      extensao: ext as '.txt' | '.md',
      checksum,
      processadoEm: new Date().toISOString(),
      quantidadeTrechos: partes.length,
    });
    documentosProcessados += 1;
  }

  await writeFile(docsPath, JSON.stringify(documentos, null, 2), 'utf8');

  if (trechos.length > 0 || !existsSync(trechosPath)) {
    const jsonl = trechos.map((t) => JSON.stringify(t)).join('\n');
    await writeFile(trechosPath, jsonl, 'utf8');
  }

  return {
    documentosProcessados,
    documentosIgnorados,
    trechosGerados: trechos.length,
    erros,
  };
}

describe('Ingestão Documental RAG (Encontro 17)', () => {
  let tempRoot: string;
  let sourceDir: string;
  let outputDir: string;

  beforeEach(async () => {
    tempRoot = await mkdtemp(join(tmpdir(), 'rag-ingestao-test-'));
    sourceDir = join(tempRoot, 'fonte');
    outputDir = join(tempRoot, 'saida');
    await mkdir(sourceDir, { recursive: true });
  });

  afterEach(async () => {
    await rm(tempRoot, { recursive: true, force: true });
  });

  it('processa .txt e .md, ignora extensão não suportada e arquivo vazio', async () => {
    await writeFile(
      join(sourceDir, 'regras.md'),
      'Regra 1: Indisponibilidade ampla é CRITICA.\n\nRegra 2: Dúvida é BAIXA.',
      'utf8',
    );
    await writeFile(
      join(sourceDir, 'sla.txt'),
      'Atendimento crítico em até 15 minutos.',
      'utf8',
    );
    await writeFile(join(sourceDir, 'vazio.txt'), '   \r\n  ', 'utf8');
    await writeFile(join(sourceDir, 'ignorado.pdf'), '%PDF', 'utf8');

    const res = await executarIngestaoRagContrato(sourceDir, outputDir);

    expect(res.documentosProcessados).toBe(2);
    expect(res.documentosIgnorados).toBe(2);
    expect(res.trechosGerados).toBe(3);
    expect(res.erros).toEqual([]);

    const docs = JSON.parse(
      await readFile(join(outputDir, 'documentos.json'), 'utf8'),
    ) as DocumentoCatalogado[];
    expect(docs.map((d) => d.origem)).toEqual(['regras.md', 'sla.txt']);

    const linhas = (await readFile(join(outputDir, 'trechos.jsonl'), 'utf8'))
      .trim()
      .split('\n');
    expect(linhas).toHaveLength(3);
  });

  it('fatia parágrafo longo (> 1200 chars) respeitando o limite por trecho', async () => {
    const paragrafoLongo = 'A'.repeat(2500);
    await writeFile(join(sourceDir, 'longo.txt'), paragrafoLongo, 'utf8');

    const res = await executarIngestaoRagContrato(sourceDir, outputDir);

    expect(res.documentosProcessados).toBe(1);
    expect(res.trechosGerados).toBe(3);

    const trechos = (await readFile(join(outputDir, 'trechos.jsonl'), 'utf8'))
      .trim()
      .split('\n')
      .map((l) => JSON.parse(l) as TrechoDocumento);

    expect(trechos.every((t) => t.texto.length <= 1200)).toBe(true);
    expect(trechos.map((t) => t.ordem)).toEqual([1, 2, 3]);
  });

  it('ignora documentos com checksum repetido em reprocessamento sem alteração', async () => {
    await writeFile(
      join(sourceDir, 'regras.md'),
      'Conteúdo estável de priorização.',
      'utf8',
    );

    const primeira = await executarIngestaoRagContrato(sourceDir, outputDir);
    expect(primeira.documentosProcessados).toBe(1);
    expect(primeira.documentosIgnorados).toBe(0);

    const segunda = await executarIngestaoRagContrato(sourceDir, outputDir);
    expect(segunda.documentosProcessados).toBe(0);
    expect(segunda.documentosIgnorados).toBe(1);
  });

  it('registra erro controlado para arquivo ilegível sem interromper os demais', async () => {
    await writeFile(
      join(sourceDir, 'valido.txt'),
      'Documento legível.',
      'utf8',
    );
    await mkdir(join(sourceDir, 'corrompido.md'));

    const res = await executarIngestaoRagContrato(sourceDir, outputDir);

    expect(res.documentosProcessados).toBe(1);
    expect(res.erros).toHaveLength(1);
    expect(res.erros[0]).toContain('corrompido.md');
    expect(res.erros[0]).not.toContain(tempRoot);
  });

  it('trata diretório ausente sem vazar caminho interno do servidor', async () => {
    const ausente = join(tempRoot, 'pasta-inexistente-secreta');

    const res = await executarIngestaoRagContrato(ausente, outputDir);

    expect(res.documentosProcessados).toBe(0);
    expect(res.erros).toHaveLength(1);
    expect(res.erros[0]).not.toContain(tempRoot);
    expect(res.erros[0]).not.toContain('pasta-inexistente-secreta');
  });
});
