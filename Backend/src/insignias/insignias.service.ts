import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';

import { SistemaService } from '../sistema/sistema.service';

export type NombreInsignia = 'principiante' | 'experto';

export interface ResumenInsignia {
  trabajos_completados: number;
  insignia: NombreInsignia | null;
}

export interface TrabajadorParaInsignia {
  id: number;
  estadoPerfil: string;
}

@Injectable()
export class InsigniasService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly sistema: SistemaService,
  ) {}

  // Un solo trabajador
  async resumen(idTrabajador: number, estadoPerfil: string): Promise<ResumenInsignia> {
    const mapa = await this.resumenes([{ id: idTrabajador, estadoPerfil }]);
    return mapa.get(idTrabajador)!;
  }

  // Varios trabajadores con una sola consulta (evita una consulta por fila)
  async resumenes(
    trabajadores: TrabajadorParaInsignia[],
  ): Promise<Map<number, ResumenInsignia>> {
    const conteos = await this.contarCompletados(trabajadores.map((t) => t.id));
    const limite = await this.sistema.obtenerNumero('trabajos_min_experto', 4);

    const mapa = new Map<number, ResumenInsignia>();
    for (const t of trabajadores) {
      const n = conteos.get(t.id) ?? 0;
      let insignia: NombreInsignia | null = null;
      if (t.estadoPerfil === 'aprobado') {
        insignia = n >= limite ? 'experto' : 'principiante';
      }
      mapa.set(t.id, { trabajos_completados: n, insignia });
    }
    return mapa;
  }

  // Solo cuentan los trabajos con estado 'terminado'; los cancelados no
  private async contarCompletados(ids: number[]): Promise<Map<number, number>> {
    const mapa = new Map<number, number>();
    if (ids.length === 0) return mapa;

    const filas: { id_trabajador: number; n: number }[] = await this.dataSource.query(
      `SELECT id_trabajador, COUNT(*)::int AS n
         FROM trabajos
        WHERE id_trabajador = ANY($1)
          AND estado = 'terminado'
        GROUP BY id_trabajador`,
      [ids],
    );
    for (const f of filas) mapa.set(Number(f.id_trabajador), Number(f.n));
    return mapa;
  }
}