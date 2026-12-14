
import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { mensajeDeError } from '../../core/errores';
import { Pago } from '../../core/modelos';
import { SupervisionService } from '../../core/supervision.service';

@Component({
  selector: 'app-disputas-efectivo',
  imports: [RouterLink, CurrencyPipe, DatePipe, FormsModule],
  template: `
    <h1 class="h3 mb-3">Disputas de efectivo</h1>

    <p class="text-muted">
      Revisa los pagos en efectivo que se encuentran en disputa y registra
      la resolución correspondiente.
    </p>

    @if (mensaje()) {
      <div class="alert alert-success py-2">{{ mensaje() }}</div>
    }

    @if (error()) {
      <div class="alert alert-danger py-2">{{ error() }}</div>
    }

    @if (cargando()) {
      <div class="text-muted">Cargando disputas...</div>
    } @else if (disputas().length === 0) {
      <div class="card">
        <div class="card-body text-center text-muted">
          No hay disputas de efectivo pendientes.
        </div>
      </div>
    } @else {
      <div class="row g-3">
        @for (p of disputas(); track p.id_pago) {
          <div class="col-12 col-lg-6">
            <div class="card h-100">
              <div class="card-body">

                <div class="d-flex justify-content-between align-items-start">
                  <div>
                    <strong>Pago #{{ p.id_pago }}</strong>
                    <div class="h5 mt-2 mb-1">
                      {{ p.monto | currency: 'BOB' : 'Bs ' : '1.2-2' }}
                    </div>
                  </div>

                  <span class="badge text-bg-warning">
                    {{ p.estado }}
                  </span>
                </div>

                <div class="small text-muted mt-2">
                  <div>
                    <a [routerLink]="['/trabajos', p.id_trabajo]">
                      Trabajo #{{ p.id_trabajo }}
                    </a>
                  </div>
                  <div>Tipo de pago: {{ p.tipo }}</div>
                  <div>Medio: {{ p.medio }}</div>
                  <div>
                    Fecha: {{ p.fecha_pago | date: 'dd/MM/yyyy HH:mm' }}
                  </div>
                  <div>
                    Comisión:
                    {{ p.comision | currency: 'BOB' : 'Bs ' : '1.2-2' }}
                  </div>
                </div>

                <hr />

                @if (resolviendo() === p.id_pago) {
                  <div class="border rounded p-3">
                    <h2 class="h6">Resolver disputa</h2>

                    <p class="small">
                      Resultado de la verificación:
                      <strong>
                        {{ recibido() ? 'Efectivo recibido' : 'Efectivo no recibido' }}
                      </strong>
                    </p>

                    <form (ngSubmit)="resolver(p)">
                      <label class="form-label">
                        Motivo de la resolución
                      </label>

                      <textarea
                        class="form-control"
                        rows="3"
                        maxlength="300"
                        [ngModel]="motivo()"
                        (ngModelChange)="motivo.set($event)"
                        [ngModelOptions]="{ standalone: true }"
                        placeholder="Explica el motivo de la decisión..."
                        required
                      ></textarea>

                      <div class="small text-muted mt-1">
                        Mínimo 3 y máximo 300 caracteres.
                        {{ motivo().trim().length }}/300
                      </div>

                      <div class="d-flex gap-2 mt-3">
                        <button
                          class="btn btn-primary btn-sm"
                          type="submit"
                          [disabled]="procesando() ||
                            motivo().trim().length < 3 ||
                            motivo().trim().length > 300"
                        >
                          {{ procesando() ? 'Guardando...' : 'Confirmar resolución' }}
                        </button>

                        <button
                          class="btn btn-outline-secondary btn-sm"
                          type="button"
                          [disabled]="procesando()"
                          (click)="cancelarResolucion()"
                        >
                          Cancelar
                        </button>
                      </div>
                    </form>
                  </div>
                } @else {
                  <div class="d-flex gap-2 flex-wrap">
                    <button
                      class="btn btn-success btn-sm"
                      type="button"
                      [disabled]="procesando()"
                      (click)="abrirResolucion(p, true)"
                    >
                      Efectivo recibido
                    </button>

                    <button
                      class="btn btn-outline-danger btn-sm"
                      type="button"
                      [disabled]="procesando()"
                      (click)="abrirResolucion(p, false)"
                    >
                      Efectivo no recibido
                    </button>
                  </div>
                }

              </div>
            </div>
          </div>
        }
      </div>
    }
  `,
})
export class DisputasEfectivo {
  private api = inject(SupervisionService);

  disputas = signal<Pago[]>([]);
  cargando = signal(true);
  procesando = signal(false);

  error = signal<string | null>(null);
  mensaje = signal<string | null>(null);

  resolviendo = signal<number | null>(null);
  recibido = signal<boolean | null>(null);
  motivo = signal('');

  constructor() {
    this.cargar();
  }

  cargar() {
    this.cargando.set(true);
    this.error.set(null);

    this.api.disputasEfectivo().subscribe({
      next: (lista) => {
        this.disputas.set(lista);
        this.cargando.set(false);
      },
      error: (e) => {
        this.error.set(mensajeDeError(e));
        this.cargando.set(false);
      },
    });
  }

  abrirResolucion(p: Pago, recibido: boolean) {
    this.mensaje.set(null);
    this.error.set(null);
    this.resolviendo.set(p.id_pago);
    this.recibido.set(recibido);
    this.motivo.set('');
  }

  cancelarResolucion() {
    this.resolviendo.set(null);
    this.recibido.set(null);
    this.motivo.set('');
  }

  resolver(p: Pago) {
    const texto = this.motivo().trim();
    const resultado = this.recibido();

    if (resultado === null || texto.length < 3 || texto.length > 300) {
      return;
    }

    this.procesando.set(true);
    this.error.set(null);
    this.mensaje.set(null);

    this.api.resolverDisputaEfectivo(
      p.id_pago,
      resultado,
      texto,
    ).subscribe({
      next: () => {
        this.mensaje.set(
          `La disputa del pago #${p.id_pago} fue resuelta correctamente.`,
        );

        this.procesando.set(false);
        this.cancelarResolucion();
        this.cargar();
      },
      error: (e) => {
        this.error.set(mensajeDeError(e));
        this.procesando.set(false);
      },
    });
  }
}
