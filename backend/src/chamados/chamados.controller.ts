import {
  Body,
  Query,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
  UploadedFile,
  UseInterceptors,
  Param, ParseUUIDPipe,
  Patch,
  UseGuards,
} from '@nestjs/common';
import { ClassificarChamadoDto } from './dto/classificar-chamado.dto';
import { PriorizarChamadoDto } from './dto/priorizar-chamado.dto';
import { ChamadosService } from './chamados.service';
import { FileInterceptor } from '@nestjs/platform-express/multer/interceptors/file.interceptor';
import { memoryStorage } from 'multer';
import type { File as MulterFile } from 'multer';
import { ChamadoResponseDto } from './dto/chamado-response.dto';
import type { Request, Response } from 'express';
import {
  ParseFilePipe,
  MaxFileSizeValidator,
  FileTypeValidator,
} from '@nestjs/common';
import { ListarChamadosDto } from './dto/listar-chamados.dto';
import { PerfilAtendenteGuard } from '../common/guards/perfil-atendente.guard';
import { RevisarChamadoDto } from './dto/revisar-chamado.dto';


@Controller('chamados')
export class ChamadosController {
  constructor(private readonly chamados: ChamadosService) { }

  @Get()
  listarChamados(@Query() filtros: ListarChamadosDto) {
    return this.chamados.getChamados(filtros);
  }

  @Get(':id')
  getChamadosId(@Param('id', ParseUUIDPipe) id: string) {
    return this.chamados.getChamadosId(id);
  }

  @Patch(':id/revisao')
  @UseGuards(PerfilAtendenteGuard)
  revisarChamado(@Param('id', ParseUUIDPipe) id: string, @Body() dto: RevisarChamadoDto, ): Promise<ChamadoResponseDto> {
  return this.chamados.revisarChamado(id, dto);
}

  @Post('classificar')
  classificar(@Body() dto: ClassificarChamadoDto) {
    return this.chamados.classificar(dto.texto);
  }

  @Post('priorizar')
  @HttpCode(HttpStatus.CREATED)
  @UseInterceptors(
    FileInterceptor('arquivo', {
      storage: memoryStorage(),
      limits: {
        fileSize: 5 * 1024 * 1024,
        files: 1,
      },
    }),
  )
  async priorizar(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Body() dto: PriorizarChamadoDto,
    @UploadedFile(
  new ParseFilePipe({
    validators: [
      new MaxFileSizeValidator({
        maxSize: 5 * 1024 * 1024,
      }),
      new FileTypeValidator({
        fileType: /^(image\/(png|jpeg|webp)|text\/plain)$/,
        fallbackToMimetype: true,
      }),
    ],
    fileIsRequired: false,
  }),
  )
  arquivo?: MulterFile,
  ): Promise<ChamadoResponseDto> {
    const abortController = new AbortController();

    const cancelar = () => {
      if (!res.writableEnded && !abortController.signal.aborted) {
        abortController.abort();
      }
    };

    req.on('aborted', cancelar);
    res.on('close', cancelar);

    try {
      return await this.chamados.priorizar(
        dto.texto,
        arquivo,
        abortController.signal,
      );
    } finally {
      req.off('aborted', cancelar);
      res.off('close', cancelar);
    }
  }
}
