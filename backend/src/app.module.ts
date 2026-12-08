import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { IaModule } from './ia/ia.module';
import { ChamadosModule } from './chamados/chamados.module';
import { ConversasModule } from './conversas/conversas.module';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { RagModule } from './rag/rag.module';
import { ObservabilidadeModule } from './observabilidade/observabilidade.module';

@Module({
  imports: [
    ConfigModule.forRoot({
          isGlobal: true,
        }),
    
        TypeOrmModule.forRootAsync({
          inject: [ConfigService],
          useFactory: (configService: ConfigService) => ({
            type: 'postgres',
            host: configService.get<string>('DATABASE_HOST'),
            port: configService.get<number>('DATABASE_PORT', 5432),
            username: configService.get<string>('DATABASE_USER'),
            password: configService.get<string>('DATABASE_PASSWORD'),
            database: configService.get<string>('DATABASE_NAME'),
    
            autoLoadEntities: true,
    
            synchronize: false,
          }),
        }),
    IaModule,
    ChamadosModule,
    ConversasModule,
    RagModule,
    ObservabilidadeModule,
  ],
})
export class AppModule {}
