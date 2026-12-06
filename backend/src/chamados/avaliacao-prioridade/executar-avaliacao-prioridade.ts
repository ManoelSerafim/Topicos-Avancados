import { writeFile } from 'node:fs/promises';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../../app.module';
import { ChamadosModule } from '../chamados.module';
import { ChamadosService } from '../chamados.service';
import { AvaliadorPrioridadeService } from './avaliador-prioridade.service';

async function main(): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn'],
  });

  try {
    const chamadosService = app.select(ChamadosModule).get(ChamadosService);
    const avaliador = new AvaliadorPrioridadeService(chamadosService);
    const relatorio = await avaliador.executar();

    const todosFalharamSemResposta =
      relatorio.total > 0 &&
      relatorio.conformidadeFormato === 0 &&
      relatorio.resultados.every((item) => item.erro !== null);

    if (todosFalharamSemResposta) {
      console.error(
        'Nenhum caso obteve resposta válida. Verifique se o Ollama está ativo e o modelo configurado foi baixado antes de salvar resultado-avaliacao-prioridade.json.',
      );
      console.table(
        relatorio.resultados.map((item) => ({
          id: item.id,
          tipo: item.tipo,
          esperado: item.esperado,
          erro: item.erro,
          duracaoMs: item.duracaoMs,
        })),
      );
      process.exitCode = 1;
      return;
    }

    await writeFile(
      'resultado-avaliacao-prioridade.json',
      JSON.stringify(relatorio, null, 2),
      'utf8',
    );

    console.table(
      relatorio.resultados.map((item) => ({
        id: item.id,
        tipo: item.tipo,
        esperado: item.esperado,
        obtido: item.obtido,
        correto: item.correto,
        justificativaValida: item.justificativaValida,
        duracaoMs: item.duracaoMs,
      })),
    );

    console.log({
      modelo: relatorio.modelo,
      total: relatorio.total,
      corretos: relatorio.corretos,
      acuracia: Number(relatorio.acuracia.toFixed(3)),
      conformidadeFormato: Number(relatorio.conformidadeFormato.toFixed(3)),
      taxaJustificativaValida: Number(
        relatorio.taxaJustificativaValida.toFixed(3),
      ),
      latenciaMediaMs: relatorio.latenciaMediaMs,
    });
  } finally {
    await app.close();
  }
}

void main();
