<<<<<<< HEAD

=======
>>>>>>> origin/main
import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { API_URL } from './config';
import { PerfilPublico, RendimientoRespuesta, ResultadoBusquedaTrabajadores } from './modelos';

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

  perfil(id: number) {
    return this.http.get<PerfilPublico>(
      `${API_URL}/trabajadores/${id}`,
    );
  }

  colaRevision(estado?: string) {
    let params = new HttpParams();

    if (estado) {
      params = params.set('estado', estado);
    }

    return this.http.get<PerfilRevision[]>(
      `${API_URL}/trabajadores/revision`,
      { params },
    );
  }

  detalleRevision(id: number) {
    return this.http.get<PerfilRevisionDetalle>(
      `${API_URL}/trabajadores/${id}/detalle`,
    );
  }

  revisar(
    id: number,
    estado: 'aprobado' | 'observado' | 'rechazado',
    motivo_rechazo?: string,
  ) {
    return this.http.patch<PerfilRevision>(
      `${API_URL}/trabajadores/${id}/revision`,
      {
        estado_verificacion: estado,
        ...(motivo_rechazo ? { motivo_rechazo } : {}),
      },
    );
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