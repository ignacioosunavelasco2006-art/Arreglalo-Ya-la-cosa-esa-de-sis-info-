import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';

import { mensajeDeError } from '../../core/errores';
import { Inspeccion } from '../../core/modelos';
import { InspectorService } from '../../core/inspector.service';

type Filtro = 'todas' | 'pendientes' | 'realizadas';

const ETIQUETA_ESTADO: Record<string, string> = {
  programada: 'Programada',
  reprogramada: 'Reprogramada',
  realizada: 'Realizada',
};

// Colores de Bootstrap según el estado de la visita
const CLASE_ESTADO: Record<string, string> = {
  programada: 'text-bg-primary',
  reprogramada: 'text-bg-warning',
  realizada: 'text-bg-success',
};

// CU-10: el inspector visita al trabajador y registra el resultado y el costo del transporte.
@Component({
  selector: 'app-inspecciones',
  imports: [DatePipe, CurrencyPipe, ReactiveFormsModule],
  template: `
    <div class="mb-4">
      <h1 class="h3 mb-1">Mis inspecciones</h1>
      <p class="text-white-50 mb-0">Visitas asignadas por el supervisor para verificar a los trabajadores.</p>
    </div>

    @if (mensaje()) {
      <div class="alert alert-success py-2" role="status">{{ mensaje() }}</div>
    }
    @if (error() && abierta() === null) {
      <div class="alert alert-danger py-2" role="alert">{{ error() }}</div>
    }

    @if (cargando()) {
      <div class="d-flex align-items-center gap-2 text-white-50">
        <div class="spinner-border spinner-border-sm" role="status"></div>
        Cargando tus inspecciones...
      </div>
    } @else if (inspecciones().length === 0) {
      <div class="card border-0 shadow-sm">
        <div class="card-body text-center py-5">
          <div class="h5 mb-1">No tienes inspecciones asignadas</div>
          <div class="text-muted">Cuando un supervisor te asigne una visita, aparecerá aquí.</div>
        </div>
      </div>
    } @else {
      <!-- Filtros con contador -->
      <div class="d-flex flex-wrap gap-2 mb-3" role="group" aria-label="Filtrar inspecciones">
        <button type="button" [class]="'btn btn-sm ' + (filtro() === 'todas' ? 'btn-light' : 'btn-outline-light')"
                (click)="filtro.set('todas')">
          Todas ({{ inspecciones().length }})
        </button>
        <button type="button" [class]="'btn btn-sm ' + (filtro() === 'pendientes' ? 'btn-light' : 'btn-outline-light')"
                (click)="filtro.set('pendientes')">
          Por visitar ({{ pendientes() }})
        </button>
        <button type="button" [class]="'btn btn-sm ' + (filtro() === 'realizadas' ? 'btn-light' : 'btn-outline-light')"
                (click)="filtro.set('realizadas')">
          Realizadas ({{ realizadas() }})
        </button>
      </div>

      @if (visibles().length === 0) {
        <div class="card border-0 shadow-sm">
          <div class="card-body text-center text-muted py-4">No hay inspecciones en esta categoría.</div>
        </div>
      }

      <div class="row g-3">
        @for (i of visibles(); track i.id_inspeccion) {
          <div class="col-12 col-xl-6">
            <div class="card h-100 border-0 border-start border-4 shadow-sm"
                 [class.border-primary]="i.estado === 'programada'"
                 [class.border-warning]="i.estado === 'reprogramada'"
                 [class.border-success]="i.estado === 'realizada'">
              <div class="card-body">

                <!-- Trabajador y estado -->
                <div class="d-flex align-items-center gap-3 mb-3">
                  <div class="rounded-circle bg-secondary-subtle text-secondary-emphasis fw-semibold d-flex align-items-center justify-content-center flex-shrink-0"
                       style="width: 2.75rem; height: 2.75rem" aria-hidden="true">
                    {{ iniciales(i.trabajador_nombre) }}
                  </div>
                  <div class="flex-grow-1">
                    <h2 class="h6 mb-0">{{ i.trabajador_nombre }}</h2>
                    <div class="small text-muted">Carnet {{ i.carnet_identidad }}</div>
                  </div>
                  <span [class]="'badge ' + claseEstado(i.estado)">{{ etiquetaEstado(i.estado) }}</span>
                </div>

                <!-- Datos de la visita -->
                <div class="row g-2 small mb-1">
                  <div class="col-sm-7">
                    <div class="text-muted">Visita</div>
                    <div class="fw-semibold">{{ i.fecha_programada | date: 'dd/MM/yyyy · HH:mm' }}</div>
                    @if (plazo(i); as p) {
                      <span [class]="'badge mt-1 ' + p.clase">{{ p.texto }}</span>
                    }
                  </div>
                  <div class="col-sm-5">
                    <div class="text-muted">Teléfono</div>
                    <a class="fw-semibold text-decoration-none" [href]="'tel:' + i.trabajador_telefono">{{ i.trabajador_telefono }}</a>
                  </div>
                </div>

                @if (i.estado === 'realizada') {
                  <!-- Resultado ya registrado -->
                  <div class="bg-body-tertiary rounded p-3 mt-3 small">
                    <div class="text-muted mb-1">Resultado de la visita</div>
                    <div class="mb-2">{{ i.resultado }}</div>
                    <div>
                      <span class="text-muted">Costo de transporte:</span>
                      <strong>{{ i.costo_transporte | currency: 'BOB' : 'Bs ' : '1.2-2' }}</strong>
                      <span class="text-muted">(lo paga el trabajador)</span>
                    </div>
                  </div>
                } @else if (abierta() === i.id_inspeccion) {
                  <!-- Formulario para registrar la visita -->
                  <form [formGroup]="form" (ngSubmit)="registrar(i)" novalidate class="border-top pt-3 mt-3">
                    <div class="btn-group w-100 mb-3" role="group" aria-label="¿Cómo fue la visita?">
                      <input class="btn-check" type="radio" id="r-ok" value="realizada" formControlName="estado" autocomplete="off" />
                      <label class="btn btn-outline-success" for="r-ok">Visita realizada</label>
                      <input class="btn-check" type="radio" id="r-no" value="reprogramada" formControlName="estado" autocomplete="off" />
                      <label class="btn btn-outline-warning" for="r-no">Trabajador ausente</label>
                    </div>

                    @if (form.controls.estado.value === 'realizada') {
                      <label class="form-label small mb-1" for="resultado">Resultado de la visita</label>
                      <textarea id="resultado" rows="3" class="form-control form-control-sm" formControlName="resultado" maxlength="500"
                                [class.is-invalid]="intentado() && !form.controls.resultado.value.trim()"
                                placeholder="¿Es legítimo? ¿Cuenta con herramientas y local?"></textarea>
                      <div class="d-flex justify-content-between form-text mb-3">
                        <span>Obligatorio.</span>
                        <span>{{ form.controls.resultado.value.length }}/500</span>
                      </div>

                      <label class="form-label small mb-1" for="costo">Costo de transporte</label>
                      <div class="input-group input-group-sm mb-1" style="max-width: 13rem">
                        <span class="input-group-text">Bs</span>
                        <input id="costo" type="number" min="0" step="0.01" class="form-control" formControlName="costo"
                               [class.is-invalid]="intentado() && form.controls.costo.value === null" placeholder="0.00" />
                      </div>
                      <div class="form-text mb-3">Este costo lo paga el trabajador (regla de negocio).</div>
                    } @else {
                      <label class="form-label small mb-1" for="nueva-fecha">Nueva fecha de la visita</label>
                      <input id="nueva-fecha" type="datetime-local" class="form-control form-control-sm mb-3"
                             style="max-width: 16rem" formControlName="fecha" [min]="minimaFecha()"
                             [class.is-invalid]="intentado() && !form.controls.fecha.value" />
                    }

                    @if (error()) {
                      <div class="alert alert-danger py-2 small" role="alert">{{ error() }}</div>
                    }

                    <div class="d-flex gap-2">
                      <button class="btn btn-primary btn-sm" type="submit" [disabled]="procesando()">
                        {{ procesando() ? 'Guardando...' : 'Guardar' }}
                      </button>
                      <button class="btn btn-outline-secondary btn-sm" type="button" (click)="cerrar()">Cancelar</button>
                    </div>
                  </form>
                } @else {
                  <button class="btn btn-primary btn-sm mt-3" type="button" (click)="abrir(i)">Registrar visita</button>
                }
              </div>
            </div>
          </div>
        }
      </div>
    }
  `,
})
export class Inspecciones {
  private fb = inject(FormBuilder);
  private api = inject(InspectorService);

  inspecciones = signal<Inspeccion[]>([]);
  filtro = signal<Filtro>('todas');
  abierta = signal<number | null>(null);
  cargando = signal(true);
  procesando = signal(false);
  intentado = signal(false);
  error = signal<string | null>(null);
  mensaje = signal<string | null>(null);

  form = this.fb.nonNullable.group({
    estado: ['realizada' as 'realizada' | 'reprogramada'],
    resultado: [''],
    costo: [null as number | null],
    fecha: [''],
  });

  pendientes = computed(() => this.inspecciones().filter((i) => i.estado !== 'realizada').length);
  realizadas = computed(() => this.inspecciones().filter((i) => i.estado === 'realizada').length);

  // Primero las que faltan por visitar (la más cercana arriba); después las realizadas (la más reciente arriba)
  visibles = computed(() => {
    const filtro = this.filtro();
    const lista = this.inspecciones().filter((i) =>
      filtro === 'todas' ? true : filtro === 'realizadas' ? i.estado === 'realizada' : i.estado !== 'realizada',
    );
    return [...lista].sort((a, b) => {
      const aPendiente = a.estado !== 'realizada';
      const bPendiente = b.estado !== 'realizada';
      if (aPendiente !== bPendiente) return aPendiente ? -1 : 1;
      const ta = new Date(a.fecha_programada).getTime();
      const tb = new Date(b.fecha_programada).getTime();
      return aPendiente ? ta - tb : tb - ta;
    });
  });

  constructor() {
    this.cargar();
  }

  etiquetaEstado(estado: string) {
    return ETIQUETA_ESTADO[estado] ?? estado;
  }

  claseEstado(estado: string) {
    return CLASE_ESTADO[estado] ?? 'text-bg-secondary';
  }

  iniciales(nombre?: string) {
    return (nombre ?? '?')
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0].toUpperCase())
      .join('');
  }

  // Cuántos días faltan para la visita (solo para las que no están realizadas)
  plazo(i: Inspeccion): { texto: string; clase: string } | null {
    if (i.estado === 'realizada') return null;
    const hoy = new Date();
    hoy.setHours(0, 0, 0, 0);
    const dia = new Date(i.fecha_programada);
    dia.setHours(0, 0, 0, 0);
    const dias = Math.round((dia.getTime() - hoy.getTime()) / 86_400_000);

    if (dias < 0) return { texto: `Vencida hace ${-dias} ${-dias === 1 ? 'día' : 'días'}`, clase: 'text-bg-danger' };
    if (dias === 0) return { texto: 'Hoy', clase: 'text-bg-warning' };
    if (dias === 1) return { texto: 'Mañana', clase: 'text-bg-info' };
    return { texto: `En ${dias} días`, clase: 'text-bg-light border' };
  }

  // Valor mínimo del campo datetime-local: ahora mismo, en hora local
  minimaFecha() {
    const ahora = new Date();
    ahora.setMinutes(ahora.getMinutes() - ahora.getTimezoneOffset());
    return ahora.toISOString().slice(0, 16);
  }

  abrir(i: Inspeccion) {
    this.form.reset({ estado: 'realizada', resultado: '', costo: null, fecha: '' });
    this.error.set(null);
    this.mensaje.set(null);
    this.intentado.set(false);
    this.abierta.set(i.id_inspeccion);
  }

  cerrar() {
    this.error.set(null);
    this.abierta.set(null);
  }

  registrar(i: Inspeccion) {
    this.intentado.set(true);
    const v = this.form.getRawValue();

    if (v.estado === 'realizada' && (!v.resultado.trim() || v.costo === null)) {
      this.error.set('Registra el resultado y el costo de transporte.');
      return;
    }
    if (v.estado === 'reprogramada') {
      if (!v.fecha) {
        this.error.set('Indica la nueva fecha.');
        return;
      }
      if (new Date(v.fecha).getTime() <= Date.now()) {
        this.error.set('La nueva fecha debe ser futura.');
        return;
      }
    }

    this.procesando.set(true);
    this.error.set(null);
    this.mensaje.set(null);
    this.api
      .registrarResultado(i.id_inspeccion, {
        estado: v.estado,
        ...(v.estado === 'realizada'
          ? { resultado: v.resultado.trim(), costo_transporte: v.costo! }
          : { fecha_programada: new Date(v.fecha).toISOString() }),
      })
      .subscribe({
        next: () => {
          this.mensaje.set(
            v.estado === 'realizada'
              ? 'Visita registrada: se avisó al supervisor y al trabajador.'
              : 'Inspección reprogramada.',
          );
          this.procesando.set(false);
          this.abierta.set(null);
          this.cargar();
        },
        error: (e) => {
          this.error.set(mensajeDeError(e));
          this.procesando.set(false);
        },
      });
  }

  private cargar() {
    this.api.mias().subscribe({
      next: (lista) => {
        this.inspecciones.set(lista);
        this.cargando.set(false);
      },
      error: (e) => {
        this.error.set(mensajeDeError(e));
        this.cargando.set(false);
      },
    });
  }
}