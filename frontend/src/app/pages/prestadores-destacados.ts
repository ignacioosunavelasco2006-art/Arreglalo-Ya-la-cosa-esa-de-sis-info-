import { DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { mensajeDeError } from '../core/errores';
import { MiPerfilService } from '../core/mi-perfil.service';
import { DestacadosRespuesta } from '../core/modelos';
import { TrabajadoresService } from '../core/trabajadores.service';

const MEDALLA = ['🥇', '🥈', '🥉'];

// Tarjetas con los 3 prestadores que más servicios completaron en el mes elegido.
// Se reutiliza en "Buscar trabajadores" (cliente) y en el inicio de todos los roles.
@Component({
  selector: 'app-prestadores-destacados',
  imports: [DecimalPipe, RouterLink],
  template: `
    <section class="mb-4">
      <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <h2 class="h5 text-white mb-0">⭐ Prestadores destacados del mes</h2>
        <select class="form-select form-select-sm w-auto" aria-label="Mes a consultar"
                [value]="mes()" (change)="cambiarMes($event)">
          @for (m of meses; track m.valor) {
            <option [value]="m.valor" [selected]="m.valor === mes()">{{ m.etiqueta }}</option>
          }
        </select>
      </div>

      @if (error()) {
        <div class="alert alert-danger py-2" role="alert">{{ error() }}</div>
      } @else if (cargando()) {
        <p class="text-muted mb-0">Calculando los destacados...</p>
      } @else if (datos(); as d) {
        @if (d.prestadores.length === 0) {
          <div class="alert alert-info py-2 mb-0">{{ d.mensaje }}</div>
        } @else {
          <div class="row g-3">
            @for (p of d.prestadores; track p.id_usuario) {
              <div class="col-12 col-md-4">
                <article class="card h-100">
                  <div class="card-body text-center">
                    <div class="fs-2 lh-1 mb-2" aria-hidden="true">{{ medalla(p.posicion) }}</div>

                    @if (p.foto_perfil) {
                      <img [src]="fotoUrl(p.foto_perfil)" [alt]="'Foto de ' + p.nombres" width="72" height="72"
                           class="mb-2" style="object-fit: cover; border-radius: 50%" />
                    } @else {
                      <div class="rounded-circle bg-secondary-subtle text-secondary-emphasis fw-semibold d-inline-flex align-items-center justify-content-center mb-2"
                           style="width: 72px; height: 72px" aria-hidden="true">
                        {{ iniciales(p.nombres, p.apellidos) }}
                      </div>
                    }

                    <h3 class="h6 mb-1">{{ p.nombres }} {{ p.apellidos }}</h3>
                    <div class="fw-semibold text-primary">
                      {{ p.servicios_completados }}
                      {{ p.servicios_completados === 1 ? 'servicio completado' : 'servicios completados' }}
                    </div>

                    <div class="small mb-2">
                      @if (p.total_calificaciones > 0) {
                        ★ {{ p.calificacion_promedio | number: '1.1-2' }}
                        <span class="text-muted">({{ p.total_calificaciones }})</span>
                      } @else {
                        <span class="text-muted">Sin calificaciones</span>
                      }
                    </div>

                    @if (p.categorias.length > 0) {
                      <p class="small text-muted mb-2">{{ p.categorias.join(' · ') }}</p>
                    }

                    <a class="btn btn-outline-primary btn-sm" [routerLink]="['/trabajadores', p.id_usuario]">Ver perfil</a>
                  </div>
                </article>
              </div>
            }
          </div>
        }
      }
    </section>
  `,
})
export class PrestadoresDestacados {
  private api = inject(TrabajadoresService);
  private perfiles = inject(MiPerfilService);

  // Últimos 12 meses (del actual hacia atrás). Así nunca se puede elegir un mes futuro.
  meses = this.ultimosMeses(12);

  mes = signal(this.meses[0].valor);
  datos = signal<DestacadosRespuesta | null>(null);
  cargando = signal(true);
  error = signal<string | null>(null);

  constructor() {
    this.cargar();
  }

  cambiarMes(evento: Event) {
    this.mes.set((evento.target as HTMLSelectElement).value);
    this.cargar();
  }

  medalla(posicion: number) {
    return MEDALLA[posicion - 1] ?? '';
  }

  iniciales(nombres: string, apellidos: string) {
    return `${nombres.charAt(0)}${apellidos.charAt(0)}`.toUpperCase();
  }

  fotoUrl(ruta: string | null) {
    return this.perfiles.fotoUrl(ruta);
  }

  private cargar() {
    this.cargando.set(true);
    this.error.set(null);

    this.api.destacados(this.mes()).subscribe({
      next: (respuesta) => {
        this.datos.set(respuesta);
        this.cargando.set(false);
      },
      error: (e: HttpErrorResponse) => {
        this.error.set(mensajeDeError(e));
        this.cargando.set(false);
      },
    });
  }

  private ultimosMeses(cantidad: number) {
    const lista: { valor: string; etiqueta: string }[] = [];
    const hoy = new Date();

    for (let i = 0; i < cantidad; i++) {
      const fecha = new Date(hoy.getFullYear(), hoy.getMonth() - i, 1);
      const valor = `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}`;
      const texto = fecha.toLocaleDateString('es-BO', { month: 'long', year: 'numeric' });
      lista.push({ valor, etiqueta: texto.charAt(0).toUpperCase() + texto.slice(1) });
    }
    return lista;
  }
}
