import { IsDateString, IsInt } from 'class-validator';

export class CrearInspeccionDto {
  @IsInt()
  id_supervisor_asignado: number;

  @IsDateString()
  fecha_programada: string;
}