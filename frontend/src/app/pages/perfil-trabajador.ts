import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';

import { mensajeDeError } from '../core/errores';
import { PerfilPublico } from '../core/modelos';
import { TrabajadoresService } from '../core/trabajadores.service';
import { AuthService } from '../core/auth.service';

// RF-06 / CU-06: perfil público del trabajador (sin carnet ni documentos).
@Component({
  selector: 'app-perfil-trabajador',
  imports: [DatePipe, CurrencyPipe, RouterLink],
  template: `
    <button class="btn btn-link btn-sm p-0 mb-2" type="button" (click)="volver()">&larr; Volver</button>

    @if (cargando()) {
      <div class="text-muted">Cargando...</div>
    } @else if (error()) {
      <div class="alert alert-danger">{{ error() }}</div>
    } @else if (perfil(); as p) {
      <div class="card shadow-sm mb-4">
        <div class="card-body">
          <div class="d-flex flex-wrap justify-content-between align-items-start gap-2">
            <div>
              <h1 class="h3 mb-1">{{ p.nombres }} {{ p.apellidos }}</h1>
              <div class="mb-2">
                @if (p.etiqueta === 'nuevo') {
                  <span class="badge text-bg-info">Nuevo</span>
                } @else {
                  <span class="fw-bold">★ {{ p.calificacion_promedio }}</span>
                  <span class="text-muted">({{ p.total_calificaciones }} calificaciones)</span>
                }
              </div>
            </div>
            <span [class]="'badge text-bg-' + (p.disponible ? 'success' : 'secondary')">
              {{ p.disponible ? 'Disponible' : 'No disponible' }}
            </span>
          </div>

          @if (p.descripcion) { <p>{{ p.descripcion }}</p> }

          <ul class="list-unstyled small text-muted mb-0">
            <li>{{ p.anios_experiencia }} año(s) de experiencia</li>
            <li>{{ p.trabajos_completados }} trabajo(s) completado(s)</li>
            <li class="mt-1">
              <strong>Indicador de confianza: </strong>
              @if (p.porcentaje_confianza !== null) {
                <span
                  class="badge"
                  [class.text-bg-success]="p.porcentaje_confianza >= 80"
                  [class.text-bg-warning]="p.porcentaje_confianza >= 50 && p.porcentaje_confianza < 80"
                  [class.text-bg-danger]="p.porcentaje_confianza < 50"
                >
                  {{ p.porcentaje_confianza }}%
                </span>
                <span>
                  ({{ p.trabajos_completados }} completados de
                  {{ p.trabajos_completados + p.trabajos_cancelados }} finalizados/cancelados)
                </span>
              } @else {
                <span class="badge text-bg-secondary">
                  Sin historial de servicios
                </span>
              }
            </li>
          </ul>
        </div>
      </div>

      @if (auth.rolActivo() === 'cliente') {
        @if (p.disponible && p.categorias.length > 0 && p.zonas.length > 0) {
          <div class="card shadow-sm mb-4">
            <div class="card-body">
              <h2 class="h5">Solicitar servicio a este trabajador</h2>

              <div class="row g-2 align-items-end">
                <div class="col-md-5">
                  <label class="form-label" for="servicioSolicitud">Servicio</label>
                  <select
                    id="servicioSolicitud"
                    class="form-select"
                    [value]="categoriaSolicitud() ?? ''"
                    (change)="categoriaSolicitud.set(numero($event))"
                  >
                    @for (c of p.categorias; track c.id_categoria) {
                      <option [value]="c.id_categoria">{{ c.nombre }}</option>
                    }
                  </select>
                </div>

                <div class="col-md-5">
                  <label class="form-label" for="zonaSolicitud">Zona</label>
                  <select
                    id="zonaSolicitud"
                    class="form-select"
                    [value]="zonaSolicitud() ?? ''"
                    (change)="zonaSolicitud.set(numero($event))"
                  >
                    @for (z of p.zonas; track z.id_zona) {
                      <option [value]="z.id_zona">{{ z.nombre }}</option>
                    }
                  </select>
                </div>

                <div class="col-md-2">
                  <a
                    class="btn btn-primary w-100"
                    [routerLink]="['/solicitudes/nueva']"
                    [queryParams]="{
                      id_trabajador_destino: p.id_usuario,
                      id_categoria: categoriaSolicitud(),
                      id_zona: zonaSolicitud()
                    }"
                  >
                    Continuar
                  </a>
                </div>
              </div>
            </div>
          </div>
        } @else {
          <div class="alert alert-secondary">
            Este trabajador no está disponible para recibir solicitudes ahora.
          </div>
        }
      }

      <div class="row g-4">
        <div class="col-12 col-md-6">
          <h2 class="h5">Servicios que ofrece</h2>
          <ul class="list-group">
            @for (c of p.categorias; track c.id_categoria) {
              <li class="list-group-item d-flex justify-content-between">
                {{ c.nombre }}
                @if (c.precio_estimado) {
                  <span class="text-muted small">desde {{ c.precio_estimado | currency: 'BOB' : 'Bs ' : '1.2-2' }}</span>
                }
              </li>
            } @empty {
              <li class="list-group-item text-muted">Sin servicios registrados.</li>
            }
          </ul>

          <h2 class="h5 mt-4">Zonas de cobertura</h2>
          <ul class="list-group">
            @for (z of p.zonas; track z.id_zona) {
              <li class="list-group-item">{{ z.nombre }}</li>
            } @empty {
              <li class="list-group-item text-muted">Sin zonas registradas.</li>
            }
          </ul>
        </div>

        <div class="col-12 col-md-6">
          <h2 class="h5">Comentarios de clientes</h2>
          @for (c of p.comentarios; track $index) {
            <div class="card mb-2"><div class="card-body py-2">
              <div class="d-flex justify-content-between">
                <strong>{{ '★'.repeat(c.puntaje) }}<span class="text-muted">{{ '★'.repeat(5 - c.puntaje) }}</span></strong>
                <span class="small text-muted">{{ c.fecha | date: 'dd/MM/yyyy' }}</span>
              </div>
              <p class="mb-1 small">{{ c.comentario }}</p>
              @if (c.respuesta_trabajador) {
                <div class="small border-start ps-2 text-muted">
                  <strong>Respuesta del trabajador:</strong> {{ c.respuesta_trabajador }}
                </div>
              }
            </div></div>
          } @empty {
            <div class="text-muted">Todavía no tiene comentarios.</div>
          }
        </div>
      </div>
    }
  `,
})
export class PerfilTrabajador {
  private ruta = inject(ActivatedRoute);
  private api = inject(TrabajadoresService);
  protected auth = inject(AuthService);

  categoriaSolicitud = signal<number | null>(null);
  zonaSolicitud = signal<number | null>(null);
  perfil = signal<PerfilPublico | null>(null);
  cargando = signal(true);
  error = signal<string | null>(null);

  constructor() {
    const id = Number(this.ruta.snapshot.paramMap.get('id'));
    this.api.perfil(id).subscribe({
      next: (p) => {
        const categoriaFiltro = Number(this.ruta.snapshot.queryParamMap.get('categoria'));
        const zonaFiltro = Number(this.ruta.snapshot.queryParamMap.get('zona'));

        const categoriaElegida = p.categorias.some(
          (c) => c.id_categoria === categoriaFiltro,
        )
          ? categoriaFiltro
          : p.categorias[0]?.id_categoria ?? null;

        const zonaElegida = p.zonas.some(
          (z) => z.id_zona === zonaFiltro,
        )
          ? zonaFiltro
          : p.zonas[0]?.id_zona ?? null;

        this.categoriaSolicitud.set(categoriaElegida);
        this.zonaSolicitud.set(zonaElegida);
        this.perfil.set(p);
        this.cargando.set(false);
      },
      error: (e) => {
        this.error.set(mensajeDeError(e));
        this.cargando.set(false);
      },
    });
  }

  numero(event: Event): number | null {
    const valor = (event.target as HTMLSelectElement).value;
    return valor ? Number(valor) : null;
  }

  volver() {
    history.back();
  }
}