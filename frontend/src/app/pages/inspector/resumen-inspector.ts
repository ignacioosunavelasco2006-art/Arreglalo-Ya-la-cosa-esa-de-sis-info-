import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Inspeccion } from '../../core/modelos';
import { InspectorService } from '../../core/inspector.service';

// Resumen que ve el inspector al entrar: sus números, su próxima visita y cómo funciona su trabajo.
@Component({
  selector: 'app-resumen-inspector',
  imports: [DatePipe, RouterLink],
  template: `
    @if (!cargando() && !falloCarga()) {
      <div class="row g-3 mb-4">
        <!-- Números -->
        <div class="col-4 col-lg-2">
          <div class="card h-100 text-center">
            <div class="card-body py-3">
              <div class="display-6 fw-bold text-primary">{{ pendientes().length }}</div>
              <div class="small text-muted">Por visitar</div>
            </div>
          </div>
        </div>
        <div class="col-4 col-lg-2">
          <div class="card h-100 text-center">
            <div class="card-body py-3">
              <div class="display-6 fw-bold text-success">{{ realizadas() }}</div>
              <div class="small text-muted">Realizadas</div>
            </div>
          </div>
        </div>
        <div class="col-4 col-lg-2">
          <div class="card h-100 text-center">
            <div class="card-body py-3">
              <div class="display-6 fw-bold text-dark">{{ inspecciones().length }}</div>
              <div class="small text-muted">En total</div>
            </div>
          </div>
        </div>

        <!-- Próxima visita -->
        <div class="col-12 col-lg-6">
          <div class="card h-100 border-start border-4 border-primary">
            <div class="card-body">
              <div class="small text-uppercase text-muted fw-semibold mb-1">Tu próxima visita</div>
              @if (proxima(); as p) {
                <div class="d-flex justify-content-between align-items-start gap-2">
                  <div>
                    <div class="h5 mb-0">{{ p.trabajador_nombre }}</div>
                    <div class="text-muted small">{{ p.fecha_programada | date: 'dd/MM/yyyy · HH:mm' }} · Tel. {{ p.trabajador_telefono }}</div>
                  </div>
                  @if (plazo(p); as pl) {
                    <span [class]="'badge ' + pl.clase">{{ pl.texto }}</span>
                  }
                </div>
                <a class="btn btn-primary btn-sm mt-3" routerLink="/inspector/inspecciones">Ver y registrar visita</a>
              } @else {
                <div class="h6 mb-1">Estás al día 🎉</div>
                <div class="text-muted small">Cuando un supervisor te asigne una visita, aparecerá aquí.</div>
              }
            </div>
          </div>
        </div>
      </div>
    }

    <!-- Cómo funciona -->
    <div class="card mb-4">
      <div class="card-body">
        <h2 class="h6 text-uppercase text-muted fw-semibold mb-3">Cómo funciona tu trabajo</h2>
        <div class="row g-3">
          <div class="col-md-4 d-flex gap-3">
            <div class="paso">1</div>
            <div>
              <div class="fw-semibold">Recibes la asignación</div>
              <div class="small text-muted">Un supervisor te asigna a un trabajador y una fecha. Te llega un aviso.</div>
            </div>
          </div>
          <div class="col-md-4 d-flex gap-3">
            <div class="paso">2</div>
            <div>
              <div class="fw-semibold">Visitas al trabajador</div>
              <div class="small text-muted">Verificas que sea legítimo y que cuente con herramientas y local.</div>
            </div>
          </div>
          <div class="col-md-4 d-flex gap-3">
            <div class="paso">3</div>
            <div>
              <div class="fw-semibold">Registras el resultado</div>
              <div class="small text-muted">Anotas lo que viste y el costo del transporte. Si no estaba, reprogramas.</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: `
    .paso {
      flex: 0 0 auto;
      width: 2.25rem;
      height: 2.25rem;
      border-radius: 50%;
      display: grid;
      place-items: center;
      font-weight: 700;
      color: #fff;
      background: linear-gradient(135deg, #0d9488, #2563eb);
    }
  `,
})
export class ResumenInspector {
  private api = inject(InspectorService);

  inspecciones = signal<Inspeccion[]>([]);
  cargando = signal(true);
  falloCarga = signal(false);

  pendientes = computed(() => this.inspecciones().filter((i) => i.estado !== 'realizada'));
  realizadas = computed(() => this.inspecciones().filter((i) => i.estado === 'realizada').length);

  // La visita pendiente con la fecha más cercana
  proxima = computed(() => {
    const ordenadas = [...this.pendientes()].sort(
      (a, b) => new Date(a.fecha_programada).getTime() - new Date(b.fecha_programada).getTime(),
    );
    return ordenadas[0] ?? null;
  });

  constructor() {
    this.api.mias().subscribe({
      next: (lista) => {
        this.inspecciones.set(lista);
        this.cargando.set(false);
      },
      // Si falla, simplemente no se muestran los números; el resto del inicio sigue funcionando
      error: () => {
        this.falloCarga.set(true);
        this.cargando.set(false);
      },
    });
  }

  plazo(i: Inspeccion): { texto: string; clase: string } {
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
}