import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Request } from 'express';

@Injectable()
export class PerfilAtendenteGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();

    const perfil = request.headers['x-perfil-usuario'];

    if (perfil !== 'ATENDENTE') {
      throw new ForbiddenException(
        'Apenas usuários com perfil ATENDENTE podem revisar chamados',
      );
    }

    return true;
  }
}