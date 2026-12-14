import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { API_URL } from './config';
import { Pago } from './modelos';

export interface TarjetaBanco {
  id_tarjeta: number;
  banco: string;
  tipo: string;
  marca: string;
  titular: string;
  numero_enmascarado: string;
  fecha_expiracion: string;
  saldo: number;
}

@Injectable({ providedIn: 'root' })
export class PagosService {
  private http = inject(HttpClient);

  misTarjetas() {
    return this.http.get<TarjetaBanco[]>(`${API_URL}/pagos/mis-tarjetas`);
  }

  anticipo(idTrabajo: number, medio: 'plataforma' | 'qr' | 'tarjeta', idTarjeta?: number) {
    return this.http.post<Pago>(`${API_URL}/pagos/anticipo`, {
      id_trabajo: idTrabajo,
      medio,
      ...(idTarjeta ? { id_tarjeta: idTarjeta } : {}),
    });
  }

  delTrabajo(idTrabajo: number) {
    return this.http.get<Pago[]>(`${API_URL}/pagos/trabajo/${idTrabajo}`);
  }

  // RF-24: el trabajador confirma si recibió el efectivo
  confirmarEfectivo(idPago: number, recibido: boolean) {
    return this.http.patch(`${API_URL}/pagos/${idPago}/efectivo`, { recibido });
  }

  cancelar(idTrabajo: number, motivo?: string) {
    return this.http.post(`${API_URL}/pagos/cancelaciones`, {
      id_trabajo: idTrabajo,
      ...(motivo ? { motivo } : {}),
    });
  }
}