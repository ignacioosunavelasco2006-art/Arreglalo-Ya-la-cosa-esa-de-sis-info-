import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';

import { CatalogosService } from '../../core/catalogos.service';
import { mensajeDeError } from '../../core/errores';
import { Categoria, TrabajadorBusqueda, Zona } from '../../core/modelos';
import { TrabajadoresService } from '../../core/trabajadores.service';

@Component({
  selector: 'app-explorar-trabajadores',
  imports: [RouterLink],
  template: `
    <h1 class="h3 mb-3">Buscar trabajadores</h1>

    <div class="card shadow-sm mb-3">
      <div class="card-body">
        <div class="row g-2 align-items-end">
          <div class="col-md-4">
            <label class="form-label" for="categoria">Servicio</label>
            <select
              id="categoria"
              class="form-select"
              [value]="categoria() ?? ''"
              (change)="categoria.set(numero($event))"
            >
              <option value="">Todos los servicios</option>
              @for (c of categorias(); track c.id_categoria) {
                <option [value]="c.id_categoria">{{ c.nombre }}</option>
              }
            </select>
          </div>

          <div class="col-md-4">
            <label class="form-label" for="zona">Zona</label>
            <select
              id="zona"
              class="form-select"
              [value]="zona() ?? ''"
              (change)="zona.set(numero($event))"
            >
              <option value="">Todas las zonas</option>
              @for (z of zonas(); track z.id_zona) {
                <option [value]="z.id_zona">{{ z.nombre }}</option>
              }
            </select>
          </div>

          <div class="col-md-4">
            <button class="btn btn-primary w-100" type="button" (click)="buscar()">
              Buscar
            </button>
          </div>
        </div>
      </div>
    </div>

    @if (error()) {
      <div class="alert alert-danger">{{ error() }}</div>
    } @else if (cargando()) {
      <p class="text-muted">Buscando trabajadores...</p>
    } @else if (trabajadores().length === 0) {
      <div class="alert alert-info">
        No encontramos trabajadores activos con esos filtros.
      </div>
    } @else {
      <div class="row g-3">
        @for (t of trabajadores(); track t.id_usuario) {
          <div class="col-12 col-md-6 col-xl-4">
            <article class="card h-100 shadow-sm">
              <div class="card-body">
                <h2 class="h5">{{ t.nombres }} {{ t.apellidos }}</h2>

                @if (t.etiqueta === 'nuevo') {
                  <span class="badge text-bg-info">Nuevo</span>
                } @else {
                  <p>★ {{ t.calificacion_promedio }} ({{ t.total_calificaciones }})</p>
                }

                <div class="mb-2">
                  @if (t.porcentaje_confianza !== null) {
                    <span
                      class="badge"
                      [class.text-bg-success]="t.porcentaje_confianza >= 80"
                      [class.text-bg-warning]="t.porcentaje_confianza >= 50 && t.porcentaje_confianza < 80"
                      [class.text-bg-danger]="t.porcentaje_confianza < 50"
                    >
                      Confianza: {{ t.porcentaje_confianza }}%
                    </span>
                    <small class="text-muted ms-1">
                      ({{ t.trabajos_completados }}/{{ t.trabajos_completados + t.trabajos_cancelados }})
                    </small>
                  } @else {
                    <span class="badge text-bg-secondary">
                      Confianza: Sin historial
                    </span>
                  }
                </div>

                <p class="small text-muted">
                  {{ t.anios_experiencia }} año(s) de experiencia
                </p>

                @if (t.categorias.length > 0) {
                  <p class="small mb-1">
                    <strong>Servicios:</strong>
                    @for (c of t.categorias; track c.id_categoria; let ultimo = $last) {
                      {{ c.nombre }}{{ ultimo ? '' : ', ' }}
                    }
                  </p>
                }

                @if (t.zonas.length > 0) {
                  <p class="small">
                    <strong>Zonas:</strong>
                    @for (z of t.zonas; track z.id_zona; let ultima = $last) {
                      {{ z.nombre }}{{ ultima ? '' : ', ' }}
                    }
                  </p>
                }

                <a
                  class="btn btn-outline-primary btn-sm"
                  [routerLink]="['/trabajadores', t.id_usuario]"
                  [queryParams]="{ categoria: categoria(), zona: zona() }"
                >
                  Ver perfil
                </a>
              </div>
            </article>
          </div>
        }
      </div>
    }
  `,
})
export class ExplorarTrabajadores {
  private catalogosApi = inject(CatalogosService);
  private trabajadoresApi = inject(TrabajadoresService);

  categorias = signal<Categoria[]>([]);
  zonas = signal<Zona[]>([]);
  trabajadores = signal<TrabajadorBusqueda[]>([]);
  categoria = signal<number | null>(null);
  zona = signal<number | null>(null);
  cargando = signal(false);
  error = signal<string | null>(null);

  constructor() {
    forkJoin({
      categorias: this.catalogosApi.categorias(),
      zonas: this.catalogosApi.zonas(),
    }).subscribe({
      next: ({ categorias, zonas }) => {
        this.categorias.set(categorias);
        this.zonas.set(zonas);
      },
      error: (e) => this.error.set(mensajeDeError(e)),
    });

    this.buscar();
  }

  numero(event: Event): number | null {
    const valor = (event.target as HTMLSelectElement).value;
    return valor ? Number(valor) : null;
  }

  buscar() {
    this.cargando.set(true);
    this.error.set(null);

    this.trabajadoresApi.buscar({
      categoria: this.categoria() ?? undefined,
      zona: this.zona() ?? undefined,
      disponibles: true,
    }).subscribe({
      next: (respuesta) => {
        this.trabajadores.set(respuesta.resultados);
        this.cargando.set(false);
      },
      error: (e) => {
        this.error.set(mensajeDeError(e));
        this.cargando.set(false);
      },
    });
  }
}