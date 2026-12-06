import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { PriorizarChamadoDto } from '../../../src/chamados/dto/priorizar-chamado.dto';

describe('PriorizarChamadoDto', () => {
  it('aplica trim antes de validar o tamanho do texto', async () => {
    const dto = plainToInstance(PriorizarChamadoDto, {
      texto: '          ',
    });

    const errors = await validate(dto);

    expect(dto.texto).toBe('');
    expect(errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ property: 'texto' }),
      ]),
    );
  });

  it('aceita texto válido com espaços externos após aplicar trim', async () => {
    const dto = plainToInstance(PriorizarChamadoDto, {
      texto: '  Texto válido com dez caracteres ou mais.  ',
    });

    const errors = await validate(dto);

    expect(dto.texto).toBe('Texto válido com dez caracteres ou mais.');
    expect(errors).toHaveLength(0);
  });
});
