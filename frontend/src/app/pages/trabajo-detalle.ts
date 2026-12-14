import { CurrencyPipe, DatePipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Observable, catchError, forkJoin, of } from 'rxjs';

import { AuthService } from '../core/auth.service';
import { CalificacionesService } from '../core/calificaciones.service';
import { API_URL } from '../core/config';
import { mensajeDeError } from '../core/errores';
import { NOMBRE_MEDIO_PAGO, NOMBRE_TIPO_PAGO } from '../core/estados';
import { CalificacionRecibida, Finalizacion, Incremento, Pago, Reclamo, TrabajoDetalle } from '../core/modelos';
import { PagosService, TarjetaBanco } from '../core/pagos.service';
import { ParametrosService } from '../core/parametros.service';
import { ReclamosService } from '../core/reclamos.service';
import { TrabajosService } from '../core/trabajos.service';
import { EstadoBadge } from '../shared/estado-badge';

const ESTADOS_CANCELABLES = ['pendiente_anticipo', 'programado', 'en_camino'];

export interface NotificacionWhatsapp {
  id_whatsapp: number;
  telefono: string;
  tipo: string;
  mensaje: string;
  enlace_wa: string;
  estado: string;
  fecha_envio: string;
}

@Component({
  selector: 'app-ver-trabajo',
  imports: [RouterLink, DatePipe, CurrencyPipe, ReactiveFormsModule, EstadoBadge],
  template: `
    <a routerLink="/trabajos" class="small">&larr; Volver a mis trabajos</a>

    @if (cargando()) {
      <div class="text-muted mt-3">Cargando...</div>
    } @else if (!trabajo()) {
      <div class="alert alert-danger mt-3">{{ error() }}</div>
    } @else if (trabajo(); as t) {
      <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mt-2 mb-3">
        <h1 class="h3 mb-0">Trabajo #{{ t.id_trabajo }}</h1>
        <div class="d-flex align-items-center gap-2">
          @if (enlaceWhatsappContacto(); as waUrl) {
            <a [href]="waUrl" target="_blank" rel="noopener noreferrer" class="btn btn-success btn-sm">
              WhatsApp {{ esCliente() ? 'al trabajador' : 'al cliente' }}
            </a>
          }
          <app-estado tipo="trabajo" [valor]="t.estado" />
        </div>
      </div>

      @if (mensaje()) { <div class="alert alert-success py-2">{{ mensaje() }}</div> }
      @if (error()) { <div class="alert alert-danger py-2">{{ error() }}</div> }

      <!-- ====== ACCIONES DEL CLIENTE ====== -->
      @if (esCliente()) {

        @if (t.estado === 'pendiente_anticipo') {
          <div class="card border-warning mb-3"><div class="card-body">
            <h2 class="h6">Paga el anticipo para programar el trabajo</h2>
            <p class="small mb-2">
              Anticipo: <strong>{{ montoAnticipo() | currency: 'BOB' : 'Bs ' : '1.2-2' }}</strong>
              ({{ porcentajeAnticipo() * 100 }} % del precio final). Se paga a la plataforma, nunca directamente al trabajador:
              el dinero queda protegido y el saldo se libera al trabajador solo cuando tÃº confirmes el trabajo terminado.
            </p>

            @if (!pasoPago()) {
              <form [formGroup]="formAnticipo" (ngSubmit)="iniciarPagoAnticipo()" class="d-flex flex-wrap gap-2 align-items-center">
                <select class="form-select form-select-sm w-auto" formControlName="medio" aria-label="Medio de pago">
                  <option value="plataforma">Pago en la plataforma</option>
                  <option value="qr">Pago por QR</option>
                  <option value="tarjeta">Pago por tarjeta</option>
                </select>
                <button class="btn btn-warning btn-sm" type="submit" [disabled]="procesando()">Pagar</button>
              </form>
            }

            @if (pasoPago() === 'qr') {
              <div class="border rounded bg-light p-3 mt-2 text-center" style="max-width: 22rem;">
                <p class="small fw-semibold mb-2">Escanea este QR desde tu app bancaria</p>
                <img [src]="urlQr()" alt="CÃ³digo QR de pago" width="190" height="190" class="img-thumbnail mb-2" />
                <div class="small text-muted mb-3">
                  Monto a transferir: <strong>{{ montoAnticipo() | currency: 'BOB' : 'Bs ' : '1.2-2' }}</strong>
                </div>
                <div class="d-flex justify-content-center gap-2">
                  <button class="btn btn-success btn-sm" type="button" [disabled]="procesando()"
                          (click)="confirmarPagoQr()">Pagado / Listo</button>
                  <button class="btn btn-outline-secondary btn-sm" type="button" [disabled]="procesando()"
                          (click)="cancelarPasoPago()">Cancelar</button>
                </div>
              </div>
            }

            @if (pasoPago() === 'tarjeta') {
              <div class="border rounded bg-light p-3 mt-2" style="max-width: 28rem;">
                <p class="small fw-semibold mb-2">Tus tarjetas registradas en el banco</p>
                @if (cargandoTarjetas()) {
                  <div class="small text-muted">Consultando tarjetas en el banco...</div>
                } @else if (tarjetasBanco().length === 0) {
                  <div class="alert alert-warning py-2 small mb-2">
                    No tienes tarjetas registradas en el banco vinculadas a tu cuenta.
                  </div>
                  <button class="btn btn-outline-secondary btn-sm" type="button" (click)="cancelarPasoPago()">Cancelar</button>
                } @else {
                  <div class="list-group mb-3">
                    @for (tar of tarjetasBanco(); track tar.id_tarjeta) {
                      <label class="list-group-item list-group-item-action d-flex justify-content-between align-items-center gap-2" style="cursor: pointer;">
                        <div class="d-flex align-items-center gap-2">
                          <input class="form-check-input mt-0" type="radio" name="tarjetaBanco"
                                 [checked]="tarjetaSeleccionada() === tar.id_tarjeta"
                                 (change)="tarjetaSeleccionada.set(tar.id_tarjeta)" />
                          <div>
                            <div class="small fw-semibold">{{ tar.banco }} Â· {{ tar.marca }} ({{ tar.tipo }})</div>
                            <div class="small text-muted">{{ tar.numero_enmascarado }} Â· Vence {{ tar.fecha_expiracion }}</div>
                          </div>
                        </div>
                        <span class="badge text-bg-light border">Saldo: {{ tar.saldo | currency: 'BOB' : 'Bs ' : '1.2-2' }}</span>
                      </label>
                    }
                  </div>
                  <div class="d-flex gap-2">
                    <button class="btn btn-success btn-sm" type="button"
                            [disabled]="procesando() || !tarjetaSeleccionada()"
                            (click)="confirmarPagoTarjeta()">Confirmar pago</button>
                    <button class="btn btn-outline-secondary btn-sm" type="button"
                            [disabled]="procesando()"
                            (click)="cancelarPasoPago()">Cancelar</button>
                  </div>
                }
              </div>
            }
          </div></div>
        }

        @for (inc of incrementosPendientes(); track inc.id_incremento) {
          <div class="card border-info mb-3"><div class="card-body">
            <h2 class="h6">El trabajador pide un incremento de precio</h2>
            <p class="mb-1"><strong>+ {{ inc.monto_adicional | currency: 'BOB' : 'Bs ' : '1.2-2' }}</strong></p>
            <p class="small">Motivo: {{ inc.justificacion }}</p>
            <p class="small text-muted">El precio no cambia si lo rechazas.</p>
            <div class="d-flex gap-2">
              <button class="btn btn-success btn-sm" type="button" [disabled]="procesando()"
                      (click)="responderIncremento(inc, true)">Aceptar</button>
              <button class="btn btn-outline-danger btn-sm" type="button" [disabled]="procesando()"
                      (click)="responderIncremento(inc, false)">Rechazar</button>
            </div>
          </div></div>
        }

        @if (finalizacionPendiente(); as fin) {
          <div class="card border-success mb-3"><div class="card-body">
            <h2 class="h6">El trabajador indica que terminÃ³ el trabajo</h2>
            <p class="small">
              Revisa el resultado. Si estÃ¡s conforme y confirmas, se cobra el saldo y se paga al trabajador
              (descontando la comisiÃ³n de la plataforma). Si no, el trabajo continÃºa.
            </p>

            @if (!mostrarRechazo()) {
              <div class="d-flex gap-2">
                <button class="btn btn-success btn-sm" type="button" [disabled]="procesando()"
                        (click)="confirmarFinalizacion(fin)">Estoy conforme, confirmar</button>
                <button class="btn btn-outline-danger btn-sm" type="button" [disabled]="procesando()"
                        (click)="mostrarRechazo.set(true)">Rechazar</button>
              </div>
            } @else {
              <form [formGroup]="formRechazo" (ngSubmit)="rechazarFinalizacion(fin)" novalidate>
                <label class="form-label small" for="motivo-rechazo">Â¿QuÃ© falta o quÃ© estÃ¡ mal?</label>
                <textarea id="motivo-rechazo" rows="2" class="form-control form-control-sm" formControlName="motivo"
                          [class.is-invalid]="formRechazo.controls.motivo.touched && formRechazo.controls.motivo.invalid"></textarea>
                <div class="invalid-feedback">Indica el motivo.</div>
                <div class="d-flex gap-2 mt-2">
                  <button class="btn btn-danger btn-sm" type="submit" [disabled]="procesando()">Enviar rechazo</button>
                  <button class="btn btn-outline-secondary btn-sm" type="button" (click)="mostrarRechazo.set(false)">Volver</button>
                </div>
              </form>
            }
          </div></div>
        }

        @if (puedeCalificar()) {
          <div class="card border-primary mb-3"><div class="card-body">
            <h2 class="h6">Califica el trabajo</h2>
            <form [formGroup]="formCalificar" (ngSubmit)="calificar()" novalidate>
              <div class="row g-2">
                <div class="col-sm-4">
                  <select class="form-select form-select-sm" formControlName="puntaje" aria-label="Puntaje">
                    <option [ngValue]="5">â˜…â˜…â˜…â˜…â˜… Excelente</option>
                    <option [ngValue]="4">â˜…â˜…â˜…â˜… Muy bueno</option>
                    <option [ngValue]="3">â˜…â˜…â˜… Regular</option>
                    <option [ngValue]="2">â˜…â˜… Malo</option>
                    <option [ngValue]="1">â˜… Muy malo</option>
                  </select>
                </div>
                <div class="col-sm-8">
                  <input class="form-control form-control-sm" formControlName="comentario"
                         placeholder="Comentario (opcional)" maxlength="500" />
                </div>
              </div>
              <button class="btn btn-primary btn-sm mt-2" type="submit" [disabled]="procesando()">Enviar calificaciÃ³n</button>
            </form>
          </div></div>
        }

        @if (esperaEfectivo()) {
          <div class="alert alert-info">
            Entrega el saldo en <strong>efectivo</strong> al trabajador. Ã‰l confirmarÃ¡ en la aplicaciÃ³n que lo recibiÃ³.
          </div>
        }

        @if (t.estado === 'terminado' || t.estado === 'en_reclamo') {
          @if (reclamoDelTrabajo(); as r) {
            <div class="alert alert-warning d-flex flex-wrap justify-content-between align-items-center gap-2">
              <span>Presentaste un reclamo sobre este trabajo.</span>
              <a class="btn btn-outline-dark btn-sm" [routerLink]="['/reclamos', r.id_reclamo]">Ver mi reclamo</a>
            </div>
          } @else if (puedeReclamar()) {
            <div class="alert alert-light border small d-flex flex-wrap justify-content-between align-items-center gap-2">
              <span>Â¿Hubo problemas? Puedes reclamar hasta el {{ limiteReclamo() | date: 'dd/MM/yyyy HH:mm' }}.</span>
              <a class="btn btn-outline-danger btn-sm" routerLink="/reclamos/nuevo" [queryParams]="{ trabajo: t.id_trabajo }">
                Presentar reclamo
              </a>
            </div>
          } @else if (t.estado === 'terminado') {
            <div class="alert alert-light border small">El plazo para presentar un reclamo sobre este trabajo ya venciÃ³.</div>
          }
        }
      } @else if (t.estado === 'pendiente_anticipo') {
        <div class="alert alert-warning">Esperando que el cliente pague el anticipo.</div>
      }

      <!-- ====== ACCIONES DEL TRABAJADOR ====== -->
      @if (esTrabajador()) {

        @if (t.estado === 'programado' || t.estado === 'en_camino') {
          <div class="card border-primary mb-3"><div class="card-body">
            <h2 class="h6">Avanza el trabajo</h2>
            <div class="d-flex flex-wrap gap-2">
              @if (t.estado === 'programado') {
                <button class="btn btn-outline-primary btn-sm" type="button" [disabled]="procesando()"
                        (click)="cambiarEstado('en_camino')">Voy en camino</button>
              }
              <button class="btn btn-primary btn-sm" type="button" [disabled]="procesando()"
                      (click)="cambiarEstado('en_proceso')">Comenzar el trabajo</button>
            </div>
            <div class="form-text">El cliente recibe un aviso con cada cambio de estado.</div>
          </div></div>
        }

        @if (enCurso()) {
          @if (incrementosPendientes().length > 0) {
            <div class="alert alert-info">
              Esperando la respuesta del cliente a tu incremento de
              <strong>{{ incrementosPendientes()[0].monto_adicional | currency: 'BOB' : 'Bs ' : '1.2-2' }}</strong>.
            </div>
          } @else {
            <div class="card mb-3"><div class="card-body">
              <h2 class="h6">Â¿SurgiÃ³ un imprevisto? Pide un incremento</h2>
              <p class="small text-muted mb-2">
                No puedes cambiar el precio sin avisar: el cliente debe aceptar el incremento. Si lo rechaza, se mantiene el precio actual.
              </p>
              <form [formGroup]="formIncremento" (ngSubmit)="pedirIncremento()" novalidate>
                <div class="row g-2">
                  <div class="col-sm-4">
                    <input type="number" min="1" step="0.01" class="form-control form-control-sm" formControlName="monto"
                           placeholder="Monto adicional (Bs)"
                           [class.is-invalid]="formIncremento.controls.monto.touched && formIncremento.controls.monto.invalid" />
                  </div>
                  <div class="col-sm-8">
                    <input class="form-control form-control-sm" formControlName="justificacion" maxlength="500"
                           placeholder="JustificaciÃ³n (mÃ­nimo 10 caracteres)"
                           [class.is-invalid]="formIncremento.controls.justificacion.touched && formIncremento.controls.justificacion.invalid" />
                  </div>
                </div>
                <button class="btn btn-outline-primary btn-sm mt-2" type="submit" [disabled]="procesando()">Enviar solicitud de incremento</button>
              </form>
            </div></div>
          }
        }

        @if (t.estado === 'en_proceso') {
          @if (finalizacionPendiente()) {
            <div class="alert alert-info">Esperando que el cliente confirme la finalizaciÃ³n del trabajo.</div>
          } @else {
            <div class="card border-success mb-3"><div class="card-body">
              <h2 class="h6">Â¿Terminaste el trabajo?</h2>
              <p class="small text-muted mb-2">
                El cliente revisarÃ¡ el resultado. Cuando lo confirme se te pagarÃ¡, descontando la comisiÃ³n de la plataforma.
              </p>
              <button class="btn btn-success btn-sm" type="button" [disabled]="procesando() || incrementosPendientes().length > 0"
                      (click)="pedirFinalizacion()">Marcar como terminado</button>
              @if (incrementosPendientes().length > 0) {
                <div class="form-text">Primero debe resolverse el incremento pendiente.</div>
              }
            </div></div>
          }
        }

        @if (saldoEfectivoPendiente(); as pago) {
          <div class="card border-warning mb-3"><div class="card-body">
            <h2 class="h6">Pago en efectivo</h2>
            <p class="small mb-2">
              El cliente debe entregarte <strong>{{ pago.monto | currency: 'BOB' : 'Bs ' : '1.2-2' }}</strong>. Â¿Lo recibiste?
            </p>
            <div class="d-flex gap-2">
              <button class="btn btn-success btn-sm" type="button" [disabled]="procesando()"
                      (click)="confirmarEfectivo(pago, true)">SÃ­, lo recibÃ­</button>
              <button class="btn btn-outline-danger btn-sm" type="button" [disabled]="procesando()"
                      (click)="confirmarEfectivo(pago, false)">No lo recibÃ­</button>
            </div>
            <div class="form-text">Si indicas que no lo recibiste, se abre un caso para un supervisor.</div>
          </div></div>
        }

        @if (t.estado === 'terminado') {
          @if (calificacionRecibida(); as cal) {
            <div class="card mb-3"><div class="card-body">
              <h2 class="h6">CalificaciÃ³n del cliente</h2>
              <p class="mb-1"><strong>{{ 'â˜…'.repeat(cal.puntaje) }}</strong>
                <span class="text-muted">{{ 'â˜…'.repeat(5 - cal.puntaje) }}</span></p>
              @if (cal.comentario) { <p class="small">{{ cal.comentario }}</p> }
              @if (cal.respuesta_trabajador) {
                <div class="small border-start ps-2 text-muted">Tu respuesta: {{ cal.respuesta_trabajador }}</div>
              } @else {
                <form [formGroup]="formRespuesta" (ngSubmit)="responderCalificacion(cal)" novalidate>
                  <input class="form-control form-control-sm" formControlName="respuesta" maxlength="500"
                         placeholder="Responde al comentario (opcional, serÃ¡ pÃºblico)" />
                  <button class="btn btn-outline-primary btn-sm mt-2" type="submit" [disabled]="procesando()">Responder</button>
                </form>
              }
            </div></div>
          }

          @if (!internaEnviada()) {
            <div class="card mb-3"><div class="card-body">
              <h2 class="h6">Califica al cliente (interno)</h2>
              <p class="small text-muted mb-2">Solo lo ve el equipo de administraciÃ³n. No aparece en el perfil del cliente.</p>
              <form [formGroup]="formInterna" (ngSubmit)="calificarCliente()" novalidate>
                <div class="row g-2">
                  <div class="col-sm-4">
                    <select class="form-select form-select-sm" formControlName="puntaje" aria-label="Puntaje del cliente">
                      <option [ngValue]="5">5 - Excelente</option>
                      <option [ngValue]="4">4 - Bueno</option>
                      <option [ngValue]="3">3 - Regular</option>
                      <option [ngValue]="2">2 - Malo</option>
                      <option [ngValue]="1">1 - ProblemÃ¡tico</option>
                    </select>
                  </div>
                  <div class="col-sm-8">
                    <input class="form-control form-control-sm" formControlName="nota" maxlength="500"
                           placeholder="Nota para administraciÃ³n (opcional)" />
                  </div>
                </div>
                <button class="btn btn-outline-secondary btn-sm mt-2" type="submit" [disabled]="procesando()">Guardar calificaciÃ³n interna</button>
              </form>
            </div></div>
          }
        }
      }

      <!-- ====== RESUMEN ====== -->
      <div class="card mb-4"><div class="card-body">
        <dl class="row small mb-0">
          @if (esCliente()) {
            <dt class="col-sm-4">Trabajador</dt>
            <dd class="col-sm-8"><a [routerLink]="['/trabajadores', t.id_trabajador]">Ver perfil del trabajador</a></dd>
          }
          <dt class="col-sm-4">DirecciÃ³n</dt><dd class="col-sm-8">{{ t.direccion_exacta ?? 'â€”' }}</dd>
          <dt class="col-sm-4">Horario programado</dt>
          <dd class="col-sm-8">
            @if (t.fecha_inicio_prog) {
              {{ t.fecha_inicio_prog | date: 'dd/MM/yyyy HH:mm' }} a {{ t.fecha_fin_prog | date: 'dd/MM/yyyy HH:mm' }}
            } @else { Sin horario definido }
          </dd>
          <dt class="col-sm-4">MÃ©todo de pago</dt><dd class="col-sm-8">{{ medioPago(t.metodo_pago) }}</dd>
          <dt class="col-sm-4">Precio final</dt>
          <dd class="col-sm-8">{{ t.precio_final | currency: 'BOB' : 'Bs ' : '1.2-2' }}</dd>
          <dt class="col-sm-4">Incrementos aceptados</dt>
          <dd class="col-sm-8">{{ t.total_incrementos | currency: 'BOB' : 'Bs ' : '1.2-2' }}</dd>
          <dt class="col-sm-4">Precio total</dt>
          <dd class="col-sm-8 fw-bold">{{ t.precio_total | currency: 'BOB' : 'Bs ' : '1.2-2' }}</dd>
        </dl>
      </div></div>

      <div class="row g-4">
        <div class="col-12 col-lg-7">
          <h2 class="h5">Pagos</h2>
          <div class="table-responsive">
            <table class="table table-sm bg-white">
              <thead><tr><th>Concepto</th><th>Medio</th><th>Monto</th><th>Estado</th><th>Fecha</th></tr></thead>
              <tbody>
                @for (p of pagos(); track p.id_pago) {
                  <tr>
                    <td>{{ tipoPago(p.tipo) }}</td>
                    <td>{{ medioPago(p.medio) }}</td>
                    <td>{{ p.monto | currency: 'BOB' : 'Bs ' : '1.2-2' }}</td>
                    <td><app-estado tipo="pago" [valor]="p.estado" /></td>
                    <td>{{ p.fecha_pago | date: 'dd/MM/yy HH:mm' }}</td>
                  </tr>
                } @empty {
                  <tr><td colspan="5" class="text-muted text-center">AÃºn no hay pagos.</td></tr>
                }
              </tbody>
            </table>
          </div>

          @if (t.incrementos.length > 0) {
            <h2 class="h5 mt-4">Incrementos de precio</h2>
            <ul class="list-group">
              @for (inc of t.incrementos; track inc.id_incremento) {
                <li class="list-group-item d-flex justify-content-between align-items-start">
                  <div>
                    <strong>+ {{ inc.monto_adicional | currency: 'BOB' : 'Bs ' : '1.2-2' }}</strong>
                    <div class="small text-muted">{{ inc.justificacion }}</div>
                  </div>
                  <app-estado tipo="incremento" [valor]="inc.estado" />
                </li>
              }
            </ul>
          }
        </div>

        <div class="col-12 col-lg-5">
          <h2 class="h5">Historial</h2>
          <ul class="list-group">
            @for (h of t.historial; track $index) {
              <li class="list-group-item small">
                <app-estado tipo="trabajo" [valor]="h.estado_nuevo" />
                <span class="text-muted ms-2">{{ h.fecha_cambio | date: 'dd/MM/yy HH:mm' }}</span>
              </li>
            }
          </ul>

          <div class="card mt-4 border-success">
            <div class="card-header bg-success text-white py-2 small fw-semibold">
              Notificaciones WhatsApp automÃ¡ticas (Simulador)
            </div>
            <ul class="list-group list-group-flush">
              @for (w of mensajesWhatsapp(); track w.id_whatsapp) {
                <li class="list-group-item small">
                  <div class="d-flex justify-content-between text-muted mb-1">
                    <span>Para: {{ w.telefono }}</span>
                    <span>{{ w.fecha_envio | date: 'dd/MM HH:mm' }}</span>
                  </div>
                  <div style="white-space: pre-line;">{{ w.mensaje }}</div>
                  <a [href]="w.enlace_wa" target="_blank" rel="noopener noreferrer" class="small text-success">
                    Abrir en WhatsApp Web &nearr;
                  </a>
                </li>
              } @empty {
                <li class="list-group-item small text-muted">AÃºn no hay mensajes de WhatsApp registrados.</li>
              }
            </ul>
          </div>

          @if (puedeCancelar()) {
            <div class="mt-4">
              @if (!mostrarCancelar()) {
                <button class="btn btn-outline-danger btn-sm" type="button" (click)="mostrarCancelar.set(true)">
                  Cancelar trabajo
                </button>
              } @else {
                <form class="card card-body border-danger" [formGroup]="formCancelar" (ngSubmit)="cancelar()">
                  <label class="form-label small" for="motivo-cancel">Motivo (opcional)</label>
                  <input id="motivo-cancel" class="form-control form-control-sm" formControlName="motivo" maxlength="300" />
                  @if (esCliente()) {
                    <div class="form-text">
                      Puedes cancelar hasta 2 horas antes del servicio. Si ya pagaste el anticipo, se te devolverÃ¡
                      en un mÃ¡ximo de 3 dÃ­as.
                    </div>
                  } @else {
                    <div class="form-text text-danger">
                      Las cancelaciones repetidas del trabajador pueden suspender su cuenta.
                    </div>
                  }
                  <div class="d-flex gap-2 mt-2">
                    <button class="btn btn-danger btn-sm" type="submit" [disabled]="procesando()">Confirmar cancelaciÃ³n</button>
                    <button class="btn btn-outline-secondary btn-sm" type="button" (click)="mostrarCancelar.set(false)">Volver</button>
                  </div>
                </form>
              }
            </div>
          }
        </div>
      </div>
    }
  `,
})
export class VerTrabajo {
  private ruta = inject(ActivatedRoute);
  private fb = inject(FormBuilder);
  private http = inject(HttpClient);
  private auth = inject(AuthService);
  private api = inject(TrabajosService);
  private pagosApi = inject(PagosService);
  private calificacionesApi = inject(CalificacionesService);
  private parametros = inject(ParametrosService);
  private reclamosApi = inject(ReclamosService);

  private id = Number(this.ruta.snapshot.paramMap.get('id'));

  trabajo = signal<TrabajoDetalle | null>(null);
  pagos = signal<Pago[]>([]);
  mensajesWhatsapp = signal<NotificacionWhatsapp[]>([]);
  porcentajeAnticipo = signal(0.25);
  puedeCalificar = signal(false);
  calificacionRecibida = signal<CalificacionRecibida | null>(null);
  reclamoDelTrabajo = signal<Reclamo | null>(null);
  diasReclamo = signal(7);
  internaEnviada = signal(false);

  cargando = signal(true);
  procesando = signal(false);
  error = signal<string | null>(null);
  mensaje = signal<string | null>(null);
  mostrarRechazo = signal(false);
  mostrarCancelar = signal(false);

  pasoPago = signal<'qr' | 'tarjeta' | null>(null);
  tarjetasBanco = signal<TarjetaBanco[]>([]);
  cargandoTarjetas = signal(false);
  tarjetaSeleccionada = signal<number | null>(null);

  private usuarioId = computed(() => this.auth.usuario()?.id_usuario);
  esCliente = computed(() => this.trabajo()?.id_cliente === this.usuarioId());
  esTrabajador = computed(() => this.trabajo()?.id_trabajador === this.usuarioId());

  enlaceWhatsappContacto = computed(() => {
    const t = this.trabajo();
    if (!t) return null;
    const telRaw = this.esCliente() ? t.trabajador_telefono : t.cliente_telefono;
    const nombre = this.esCliente() ? t.trabajador_nombre : t.cliente_nombre;
    if (!telRaw) return null;
    const limpio = telRaw.replace(/\D/g, '');
    const numero = limpio.startsWith('591') ? limpio : `591${limpio}`;
    const texto = `Hola ${nombre ?? ''}, te escribo desde *Arreglalo Ya* por el Trabajo #${t.id_trabajo}.`;
    return `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`;
  });

  montoAnticipo = computed(() => (this.trabajo()?.precio_final ?? 0) * this.porcentajeAnticipo());
  urlQr = computed(() => {
    const monto = this.montoAnticipo().toFixed(2);
    const data = encodeURIComponent(`ArreglaloYa|Trabajo:${this.id}|Monto:Bs${monto}`);
    return `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${data}`;
  });
  incrementosPendientes = computed<Incremento[]>(
    () => this.trabajo()?.incrementos.filter((i) => i.estado === 'pendiente') ?? [],
  );
  finalizacionPendiente = computed<Finalizacion | undefined>(() =>
    this.trabajo()?.finalizaciones.find((f) => f.estado === 'pendiente'),
  );
  // RN-07: el cliente puede reclamar hasta N dÃ­as (7) despuÃ©s del cierre
  limiteReclamo = computed(() => {
    const cierre = this.trabajo()?.fecha_cierre;
    return cierre ? new Date(new Date(cierre).getTime() + this.diasReclamo() * 86_400_000) : null;
  });
  puedeReclamar = computed(() => {
    const limite = this.limiteReclamo();
    return this.trabajo()?.estado === 'terminado' && !!limite && limite.getTime() > Date.now();
  });
  enCurso = computed(() => ['programado', 'en_camino', 'en_proceso'].includes(this.trabajo()?.estado ?? ''));
  saldoEfectivoPendiente = computed(() =>
    this.pagos().find((p) => p.tipo === 'saldo' && p.medio === 'efectivo' && p.estado === 'pendiente'),
  );
  puedeCancelar = computed(() => {
    const t = this.trabajo();
    return !!t && ESTADOS_CANCELABLES.includes(t.estado) && (this.esCliente() || this.esTrabajador());
  });
  esperaEfectivo = computed(
    () =>
      this.trabajo()?.metodo_pago === 'efectivo' &&
      this.trabajo()?.estado === 'terminado' &&
      this.pagos().some((p) => p.tipo === 'saldo' && p.estado === 'pendiente'),
  );

  formAnticipo = this.fb.nonNullable.group({ medio: ['plataforma' as 'plataforma' | 'qr' | 'tarjeta'] });
  formRechazo = this.fb.nonNullable.group({
    motivo: ['', [Validators.required, Validators.maxLength(300)]],
  });
  formCancelar = this.fb.nonNullable.group({ motivo: ['', Validators.maxLength(300)] });
  formIncremento = this.fb.nonNullable.group({
    monto: [null as number | null, [Validators.required, Validators.min(0.01)]],
    justificacion: ['', [Validators.required, Validators.minLength(10), Validators.maxLength(500)]],
  });
  formRespuesta = this.fb.nonNullable.group({ respuesta: ['', Validators.maxLength(500)] });
  formInterna = this.fb.nonNullable.group({
    puntaje: [5, [Validators.required, Validators.min(1), Validators.max(5)]],
    nota: ['', Validators.maxLength(500)],
  });
  formCalificar = this.fb.nonNullable.group({
    puntaje: [5, [Validators.required, Validators.min(1), Validators.max(5)]],
    comentario: ['', Validators.maxLength(500)],
  });

  constructor() {
    this.cargar();
  }

  tipoPago(tipo: string) {
    return NOMBRE_TIPO_PAGO[tipo] ?? tipo;
  }

  medioPago(medio: string) {
    return NOMBRE_MEDIO_PAGO[medio] ?? medio;
  }

  // ---------------- Acciones ----------------

  iniciarPagoAnticipo() {
    const medio = this.formAnticipo.getRawValue().medio;
    this.error.set(null);
    this.mensaje.set(null);

    if (medio === 'qr') {
      this.pasoPago.set('qr');
      return;
    }

    if (medio === 'tarjeta') {
      this.pasoPago.set('tarjeta');
      this.cargandoTarjetas.set(true);
      this.pagosApi.misTarjetas().subscribe({
        next: (lista) => {
          this.tarjetasBanco.set(lista);
          this.tarjetaSeleccionada.set(lista[0]?.id_tarjeta ?? null);
          this.cargandoTarjetas.set(false);
        },
        error: (e) => {
          this.error.set(mensajeDeError(e));
          this.cargandoTarjetas.set(false);
        },
      });
      return;
    }

    this.ejecutar(
      this.pagosApi.anticipo(this.id, 'plataforma'),
      'Anticipo pagado. El trabajo quedÃ³ programado y se avisÃ³ al trabajador.',
    );
  }

  confirmarPagoQr() {
    this.ejecutar(
      this.pagosApi.anticipo(this.id, 'qr'),
      'Pago por QR confirmado. El trabajo quedÃ³ programado y se avisÃ³ al trabajador.',
      () => this.pasoPago.set(null),
    );
  }

  confirmarPagoTarjeta() {
    const idTarjeta = this.tarjetaSeleccionada();
    if (!idTarjeta) return;
    this.ejecutar(
      this.pagosApi.anticipo(this.id, 'tarjeta', idTarjeta),
      'Pago con tarjeta aprobado por el banco. El trabajo quedÃ³ programado.',
      () => this.pasoPago.set(null),
    );
  }

  cancelarPasoPago() {
    this.pasoPago.set(null);
    this.error.set(null);
  }

  responderIncremento(inc: Incremento, aceptar: boolean) {
    this.ejecutar(
      this.api.responderIncremento(inc.id_incremento, aceptar),
      aceptar ? 'Incremento aceptado: el precio total se actualizÃ³.' : 'Incremento rechazado: se mantiene el precio anterior.',
    );
  }

  confirmarFinalizacion(fin: Finalizacion) {
    this.ejecutar(
      this.api.responderFinalizacion(fin.id_finalizacion, true),
      'Trabajo confirmado. Se procesÃ³ el pago al trabajador.',
    );
  }

  rechazarFinalizacion(fin: Finalizacion) {
    if (this.formRechazo.invalid) {
      this.formRechazo.markAllAsTouched();
      return;
    }
    this.ejecutar(
      this.api.responderFinalizacion(fin.id_finalizacion, false, this.formRechazo.getRawValue().motivo.trim()),
      'Rechazaste la finalizaciÃ³n: el trabajo continÃºa.',
      () => {
        this.mostrarRechazo.set(false);
        this.formRechazo.reset();
      },
    );
  }

  cancelar() {
    const motivo = this.formCancelar.getRawValue().motivo.trim();
    this.ejecutar(this.pagosApi.cancelar(this.id, motivo || undefined), 'Trabajo cancelado.', () =>
      this.mostrarCancelar.set(false),
    );
  }

  calificar() {
    const v = this.formCalificar.getRawValue();
    this.ejecutar(
      this.calificacionesApi.crear(this.id, v.puntaje, v.comentario.trim() || undefined),
      'Â¡Gracias por calificar!',
    );
  }

  // ---- Acciones del trabajador ----

  cambiarEstado(estado: 'en_camino' | 'en_proceso') {
    this.ejecutar(this.api.cambiarEstado(this.id, estado), estado === 'en_camino' ? 'Avisamos al cliente que vas en camino.' : 'Trabajo en proceso.');
  }

  pedirIncremento() {
    if (this.formIncremento.invalid) {
      this.formIncremento.markAllAsTouched();
      return;
    }
    const v = this.formIncremento.getRawValue();
    this.ejecutar(
      this.api.pedirIncremento(this.id, v.monto!, v.justificacion.trim()),
      'Solicitud enviada: el cliente debe aceptarla para que el precio cambie.',
      () => this.formIncremento.reset(),
    );
  }

  pedirFinalizacion() {
    if (!confirm('Â¿Confirmas que el trabajo estÃ¡ terminado? El cliente recibirÃ¡ la solicitud para confirmarlo.')) return;
    this.ejecutar(this.api.pedirFinalizacion(this.id), 'Solicitud enviada: esperando la confirmaciÃ³n del cliente.');
  }

  confirmarEfectivo(pago: Pago, recibido: boolean) {
    this.ejecutar(
      this.pagosApi.confirmarEfectivo(pago.id_pago, recibido),
      recibido ? 'Pago en efectivo confirmado.' : 'Registramos que no lo recibiste: un supervisor revisarÃ¡ el caso.',
    );
  }

  responderCalificacion(cal: CalificacionRecibida) {
    const texto = this.formRespuesta.getRawValue().respuesta.trim();
    if (!texto) return;
    this.ejecutar(this.calificacionesApi.responder(cal.id_calificacion, texto), 'Respuesta publicada.');
  }

  calificarCliente() {
    const v = this.formInterna.getRawValue();
    this.ejecutar(
      this.calificacionesApi.calificarCliente(this.id, v.puntaje, v.nota.trim() || undefined),
      'CalificaciÃ³n interna guardada. Solo la ve la administraciÃ³n.',
      () => this.internaEnviada.set(true),
    );
  }

  // ---------------- Carga y utilidades ----------------

  private cargar() {
    forkJoin({
      trabajo: this.api.obtener(this.id),
      pagos: this.pagosApi.delTrabajo(this.id),
      // Si no se pueden leer los parÃ¡metros se usa el 25 % del informe
      anticipo: this.parametros.porcentaje('anticipo', 0.25).pipe(catchError(() => of(0.25))),
      diasReclamo: this.parametros.numero('dias_reclamo', 7).pipe(catchError(() => of(7))),
    }).subscribe({
      next: ({ trabajo, pagos, anticipo, diasReclamo }) => {
        this.trabajo.set(trabajo);
        this.pagos.set(pagos);
        this.porcentajeAnticipo.set(anticipo);
        this.diasReclamo.set(diasReclamo);
        this.cargando.set(false);
        this.revisarCalificacion(trabajo);
        this.revisarCalificacionRecibida(trabajo);
        this.revisarReclamo(trabajo);
        this.cargarWhatsapp();
      },
      error: (e) => {
        this.error.set(mensajeDeError(e));
        this.cargando.set(false);
      },
    });
  }

  private cargarWhatsapp() {
    this.http.get<NotificacionWhatsapp[]>(`${API_URL}/sistema/whatsapp/mios`).subscribe({
      next: (lista) => this.mensajesWhatsapp.set(lista.slice(0, 5)),
      error: () => {},
    });
  }

  // El botÃ³n de calificar solo aparece si el trabajo terminÃ³ y aÃºn no fue calificado
  private revisarCalificacion(t: TrabajoDetalle) {
    this.puedeCalificar.set(false);
    if (t.estado !== 'terminado' || t.id_cliente !== this.usuarioId()) return;
    this.calificacionesApi.pendientes().subscribe({
      next: (lista) => this.puedeCalificar.set(lista.some((x) => x.id_trabajo === t.id_trabajo)),
      error: () => {},
    });
  }

  // Â¿El cliente ya presentÃ³ un reclamo sobre este trabajo?
  private revisarReclamo(t: TrabajoDetalle) {
    this.reclamoDelTrabajo.set(null);
    if (t.id_cliente !== this.usuarioId() || !['terminado', 'en_reclamo'].includes(t.estado)) return;
    this.reclamosApi.mios().subscribe({
      next: (lista) => this.reclamoDelTrabajo.set(lista.find((r) => r.id_trabajo === t.id_trabajo) ?? null),
      error: () => {},
    });
  }

  // Si el trabajador ya fue calificado en este trabajo, se muestra para que pueda responder
  private revisarCalificacionRecibida(t: TrabajoDetalle) {
    this.calificacionRecibida.set(null);
    if (t.estado !== 'terminado' || t.id_trabajador !== this.usuarioId()) return;
    this.calificacionesApi.delTrabajador(t.id_trabajador).subscribe({
      next: (lista) => this.calificacionRecibida.set(lista.find((c) => c.id_trabajo === t.id_trabajo) ?? null),
      error: () => {},
    });
  }

  // Ejecuta una acciÃ³n; si sale bien muestra un mensaje y recarga; si falla muestra el error del servidor
  private ejecutar(peticion: Observable<unknown>, exito: string, alTerminar?: () => void) {
    this.procesando.set(true);
    this.error.set(null);
    this.mensaje.set(null);
    peticion.subscribe({
      next: () => {
        this.mensaje.set(exito);
        this.procesando.set(false);
        alTerminar?.();
        this.cargar();
      },
      error: (e) => {
        this.error.set(mensajeDeError(e));
        this.procesando.set(false);
      },
    });
  }
}
