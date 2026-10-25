import {
  Body,
  Controller,
  HttpCode,
  HttpException,
  Post,
  Res,
  ServiceUnavailableException,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import type { Response } from 'express';
import { ResponderDto } from './dto/responder.dto';
import { IaService } from './ia.service';
import { AnalisarArquivoDto } from './dto/analisar-arquivo.dto';
import { FileInterceptor } from '@nestjs/platform-express/multer/interceptors/file.interceptor';
import { memoryStorage } from 'multer';
import type { File as MulterFile } from 'multer';


@Controller('ia')
export class IaController {
  constructor(private readonly iaService: IaService) { }

  @Post('responder')
  async responder(@Body() dto: ResponderDto) {
    const resultado = await this.iaService.responder(dto.mensagem);

    return {
      resposta: resultado.resposta,
      modelo: resultado.modelo,
      uso: {
        tokensEntrada: resultado.tokensEntrada,
        tokensSaida: resultado.tokensSaida,
      },
    };
  }

  @Post('responder-stream')
  @HttpCode(200)
  async responderStream(
    @Body() dto: ResponderDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    if (!dto.mensagem.trim()) {
      response.status(400).json({
        statusCode: 400,
        message: 'A mensagem não pode conter apenas espaços',
        error: 'Bad Request',
      });
      return;
    }

    const abortController = new AbortController();

    response.on('close', () => {
      if (!response.writableEnded) {
        abortController.abort();
      }
    });

    try {
      const stream = this.iaService.gerarStream(
        dto.mensagem,
        abortController.signal,
      );

      response.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
      response.setHeader('Cache-Control', 'no-cache, no-transform');
      response.setHeader('X-Accel-Buffering', 'no');
      response.flushHeaders();

      for await (const content of stream) {
        response.write(`${JSON.stringify({ type: 'delta', content })}\n`);
      }

      response.write(`${JSON.stringify({ type: 'done' })}\n`);
      response.end();
    } catch (error: unknown) {
      if (error instanceof HttpException && !response.headersSent) {
        response.status(error.getStatus()).json(error.getResponse());
        return;
      }

      if (response.headersSent) {
        if (!response.writableEnded && !response.destroyed) {
          response.write(
            `${JSON.stringify({
              type: 'error',
              message: 'A geração foi interrompida',
            })}\n`,
          );
          response.end();
        }
        return;
      }

      throw new ServiceUnavailableException(
        'Não foi possível iniciar a geração',
      );
    }
  }


  @Post('analisar-arquivo')
  @UseInterceptors(
    FileInterceptor('arquivo', {
      storage: memoryStorage(),
      limits: {
        fileSize: 5 * 1024 * 1024,
        files: 1,
      },
    }),
  )
  analisarArquivo(
    @Body() dto: AnalisarArquivoDto,
    @UploadedFile() arquivo?: MulterFile,
  ) {
    return this.iaService.analisarArquivo(dto.prompt, arquivo);
  }
}
