import { Body, Controller, Post, UploadedFile, UseInterceptors } from '@nestjs/common';
import { ClassificarChamadoDto } from './dto/classificar-chamado.dto';
import { PriorizarChamadoDto } from './dto/priorizar-chamado.dto';
import { ChamadosService } from './chamados.service';
import { FileInterceptor } from '@nestjs/platform-express/multer/interceptors/file.interceptor';
import { memoryStorage } from 'multer';
import type { File as MulterFile } from 'multer';

@Controller('chamados')
export class ChamadosController {
  constructor(private readonly chamados: ChamadosService) { }

  @Post('classificar')
  classificar(@Body() dto: ClassificarChamadoDto) {
    return this.chamados.classificar(dto.texto);
  }

  @Post('priorizar')
  @UseInterceptors(
    FileInterceptor('arquivo', {
      storage: memoryStorage(),
      limits: {
        fileSize: 5 * 1024 * 1024,
        files: 1,
      },
    }),
  )
  priorizar(@Body() dto: PriorizarChamadoDto,
    @UploadedFile() arquivo?: MulterFile,) {
    return this.chamados.priorizar(dto.texto, arquivo);
  }
}
