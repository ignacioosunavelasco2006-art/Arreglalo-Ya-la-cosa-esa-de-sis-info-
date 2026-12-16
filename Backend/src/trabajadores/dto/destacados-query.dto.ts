import { IsOptional, Matches } from 'class-validator';

// GET /trabajadores/destacados?mes=2026-12
// "mes" es opcional: si no se envía se usa el mes actual.
export class DestacadosQueryDto {
  @IsOptional()
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/, {
    message: 'mes debe tener formato YYYY-MM (por ejemplo 2026-12)',
  })
  mes?: string;
}
