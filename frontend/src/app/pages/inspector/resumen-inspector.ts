import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Inspeccion } from '../../core/modelos';
import { SupervisionService } from '../../core/supervision.service';

@Component({
  selector: 'app-resumen-inspector',
  standalone: true,
  imports: [DatePipe, RouterLink],
  template: `
    <div class="card shadow-sm mb-3">
      <div class="card-body">
        <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
          <h2 class="h5 mb-0">Resumen de inspecciones</h2>
          <span class="badge bg-primary">
            {{ pendientes().length }} pendiente(s)
          </span>
        </div>

        @if (cargando()) {
          <p class="text-muted small mb-0">Cargando inspecciones...</p>
        } @else if (proxima(); as p) {
          <p class="mb-1 small text-muted">Próxima visita programada:</p>
          <div class="fw-semibold">
            {{ p.trabajador_nombre || ('Trabajador #' + p.id_trabajador) }}
          </div>
          <div class="small text-muted">
            Fecha: {{ p.fecha_programada | date: 'dd/MM/yyyy HH:mm' }} · Estado: {{ p.estado }}
          </div>
          <a class="btn btn-primary btn-sm mt-3" routerLink="/supervisor/inspecciones">
            Ver y registrar visita
          </a>
        } @else {
          <p class="text-muted small mb-2">No tienes inspecciones pendientes por el momento.</p>
          <a class="btn btn-outline-primary btn-sm" routerLink="/supervisor/inspecciones">
            Ir a inspecciones
          </a>
        }
      </div>
    </div>
  `,
})
export class ResumenInspector implements OnInit {
  private api = inject(SupervisionService);

  inspecciones = signal<Inspeccion[]>([]);
  cargando = signal(true);

  pendientes = computed(() =>
    this.inspecciones().filter((i) => i.estado === 'programada' || i.estado === 'reprogramada'),
  );

  proxima = computed(() => {
    const lista = [...this.pendientes()].sort(
      (a, b) => new Date(a.fecha_programada).getTime() - new Date(b.fecha_programada).getTime(),
    );
    return lista[0] ?? null;
  });

  ngOnInit() {
    this.api.misInspecciones().subscribe({
      next: (lista) => {
        this.inspecciones.set(lista);
        this.cargando.set(false);
      },
      error: () => this.cargando.set(false),
    });
  }
}