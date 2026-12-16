import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { API_URL } from './config';
import {
  DestacadosRespuesta,
  PerfilPublico,
  RendimientoRespuesta,
  ResultadoBusquedaTrabajadores,
} from './modelos';


@Injectable({ providedIn: 'root' })
export class TrabajadoresService {
  private http = inject(HttpClient);

    listarParaClasificacion() {
    return this.http.get<{
      resultados: {
        id_usuario: number;
        nombres: string;
        apellidos: string;
      }[];
    }>(`${API_URL}/trabajadores`);
  }

    // Los 3 prestadores con más servicios completados en un mes (YYYY-MM; por defecto, el mes actual)
  destacados(mes?: string) {
    let params = new HttpParams();
    if (mes) params = params.set('mes', mes);
    return this.http.get<DestacadosRespuesta>(`${API_URL}/trabajadores/destacados`, { params });
  }
  // Perfil público (sin carnet ni documentos)
  perfil(id: number) {
    return this.http.get<PerfilPublico>(`${API_URL}/trabajadores/${id}`);
  }

  buscar(filtros: {categoria?: number; zona?: number; q?: string; disponibles?: boolean;} = {}) 
  {
    let params = new HttpParams();

    if (filtros.categoria) params = params.set('categoria', filtros.categoria);
    if (filtros.zona) params = params.set('zona', filtros.zona);
    if (filtros.q) params = params.set('q', filtros.q);
    if (filtros.disponibles) params = params.set('disponibles', true);

    return this.http.get<ResultadoBusquedaTrabajadores>(
      `${API_URL}/trabajadores`,
      { params },
    );
  }

  // Panel de rendimiento del propio trabajador (el id sale del token)
  miRendimiento(desde?: string | null, hasta?: string | null) {
    return this.http.get<RendimientoRespuesta>(`${API_URL}/trabajadores/mi-perfil/rendimiento`, {
      params: this.filtrosFecha(desde, hasta),
    });
  }

  // Panel de rendimiento de todos los trabajadores (solo supervisión)
  rendimiento(desde?: string | null, hasta?: string | null) {
    return this.http.get<RendimientoRespuesta>(`${API_URL}/trabajadores/rendimiento`, {
      params: this.filtrosFecha(desde, hasta),
    });
  }

  // Solo envía los filtros que tienen valor
  private filtrosFecha(desde?: string | null, hasta?: string | null) {
    let params = new HttpParams();
    if (desde) params = params.set('desde', desde);
    if (hasta) params = params.set('hasta', hasta);
    return params;
  }
}