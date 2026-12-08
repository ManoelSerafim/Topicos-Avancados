import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { IngestaoService } from '../../../src/rag/ingestao.service';

describe('IngestaoService', () => {
  let diretorioTemporario: string;
  let ragSourceDirOriginal: string | undefined;
  let ragOutputDirOriginal: string | undefined;

  beforeEach(async () => {
    diretorioTemporario = await mkdtemp(join(tmpdir(), 'rag-ingestao-'));
    ragSourceDirOriginal = process.env.RAG_SOURCE_DIR;
    ragOutputDirOriginal = process.env.RAG_OUTPUT_DIR;
  });

  afterEach(async () => {
    if (ragSourceDirOriginal === undefined) {
      delete process.env.RAG_SOURCE_DIR;
    } else {
      process.env.RAG_SOURCE_DIR = ragSourceDirOriginal;
    }

    if (ragOutputDirOriginal === undefined) {
      delete process.env.RAG_OUTPUT_DIR;
    } else {
      process.env.RAG_OUTPUT_DIR = ragOutputDirOriginal;
    }

    await rm(diretorioTemporario, { recursive: true, force: true });
  });

  it('retorna erro controlado sem caminho interno se o diretório de fontes não existir', async () => {
    process.env.RAG_SOURCE_DIR = join(diretorioTemporario, 'inexistente');
    process.env.RAG_OUTPUT_DIR = join(diretorioTemporario, 'saida');

    const resultado = await new IngestaoService().executar();

    expect(resultado.erros).toEqual([
      {
        origem: 'diretorio-fontes',
        mensagem: 'Não foi possível acessar o diretório de fontes.',
      },
    ]);
    expect(JSON.stringify(resultado)).not.toContain(diretorioTemporario);
  });

  it('não expõe caminhos internos quando não consegue ler um arquivo', async () => {
    const diretorioFontes = join(diretorioTemporario, 'fontes');
    process.env.RAG_SOURCE_DIR = diretorioFontes;
    process.env.RAG_OUTPUT_DIR = join(diretorioTemporario, 'saida');
    await mkdir(join(diretorioFontes, 'ilegivel.txt'), { recursive: true });

    const resultado = await new IngestaoService().executar();

    expect(resultado.erros).toEqual([
      {
        origem: 'ilegivel.txt',
        mensagem: 'Não foi possível ler o arquivo de origem.',
      },
    ]);
    expect(JSON.stringify(resultado)).not.toContain(diretorioTemporario);
  });

  it('mantém todos os trechos em até 1.200 caracteres, inclusive palavras longas', async () => {
    const diretorioFontes = join(diretorioTemporario, 'fontes');
    const diretorioSaida = join(diretorioTemporario, 'saida');
    const texto = 'a'.repeat(1201);
    process.env.RAG_SOURCE_DIR = diretorioFontes;
    process.env.RAG_OUTPUT_DIR = diretorioSaida;
    await mkdir(diretorioFontes, { recursive: true });
    await writeFile(join(diretorioFontes, 'longo.txt'), texto, 'utf8');

    await new IngestaoService().executar();

    const conteudo = await readFile(
      join(diretorioSaida, 'trechos.jsonl'),
      'utf8',
    );
    const trechos = conteudo
      .trim()
      .split('\n')
      .map((linha) => JSON.parse(linha) as { texto: string });

    expect(trechos.length).toBeGreaterThan(1);
    expect(trechos.every((trecho) => trecho.texto.length <= 1200)).toBe(true);
    expect(trechos.map((trecho) => trecho.texto).join('')).toBe(texto);
  });

  it('ignora extensões não suportadas e grava documentos.json e trechos.jsonl', async () => {
    const diretorioFontes = join(diretorioTemporario, 'fontes');
    const diretorioSaida = join(diretorioTemporario, 'saida');
    process.env.RAG_SOURCE_DIR = diretorioFontes;
    process.env.RAG_OUTPUT_DIR = diretorioSaida;
    await mkdir(diretorioFontes, { recursive: true });
    await writeFile(
      join(diretorioFontes, 'regras.md'),
      'Regra 1: Indisponibilidade ampla é CRITICA.',
      'utf8',
    );
    await writeFile(join(diretorioFontes, 'anexo.pdf'), '%PDF-1.4', 'utf8');

    const resultado = await new IngestaoService().executar();

    expect(resultado).toMatchObject({
      documentosProcessados: 1,
      trechosGerados: 1,
      erros: [],
    });

    const documentos = JSON.parse(
      await readFile(join(diretorioSaida, 'documentos.json'), 'utf8'),
    ) as Array<{ origem: string }>;
    expect(documentos.map((d) => d.origem)).toEqual(['regras.md']);

    const trechos = (
      await readFile(join(diretorioSaida, 'trechos.jsonl'), 'utf8')
    )
      .trim()
      .split('\n')
      .map((linha) => JSON.parse(linha) as { origem: string; texto: string });
    expect(trechos).toHaveLength(1);
    expect(trechos[0].origem).toBe('regras.md');
  });

  it('ingere os três documentos e ignora todos na execução seguinte', async () => {
    process.env.RAG_SOURCE_DIR = join(__dirname, '../../../base-conhecimento');
    process.env.RAG_OUTPUT_DIR = join(diretorioTemporario, 'saida');
    const service = new IngestaoService();

    const primeiraExecucao = await service.executar();
    const segundaExecucao = await service.executar();
    const status = await service.status();

    expect(primeiraExecucao).toMatchObject({
      documentosProcessados: 3,
      documentosIgnorados: 0,
      erros: [],
    });
    expect(segundaExecucao.documentosIgnorados).toBe(3);
    expect(segundaExecucao.documentosProcessados).toBe(0);
    expect(status).toMatchObject({
      documentos: 3,
      trechos: primeiraExecucao.trechosGerados,
    });
    expect(status.fontes).toHaveLength(3);
  });
});
