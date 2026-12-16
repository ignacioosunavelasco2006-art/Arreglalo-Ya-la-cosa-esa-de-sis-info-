import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

import { AuthService } from '../core/auth.service';
import { ACCESOS_POR_ROL, NOMBRE_ROL } from '../core/menu';
import { ResumenInspector } from './inspector/resumen-inspector';
import { PrestadoresDestacados } from './prestadores-destacados';

const ICONO: Record<string, string> = {
  '/solicitudes/nueva': '➕',
  '/solicitudes': '📋',
  '/trabajadores': '👷',
  '/trabajos': '🔧',
  '/reclamos': '⚠️',
  '/mi-perfil': '🪪',
  '/oportunidades': '💼',
  '/mis-ofertas': '📨',
  '/calendario': '📅',
  '/rendimiento': '📈',
  '/supervisor/trabajadores': '✅',
  '/supervisor/inspecciones': '🔍',
  '/supervisor/reclamos': '⚖️',
  '/supervisor/devoluciones': '💸',
  '/supervisor/sanciones': '🚫',
  '/supervisor/catalogos': '🗂️',
  '/supervisor/reportes': '📊',
  '/admin/parametros': '⚙️',
  '/admin/usuarios': '👥',
  '/admin/bitacora': '📜',
};

const DESCRIPCION_ROL: Record<string, string> = {
  cliente: 'Publica lo que necesitas reparar, compara ofertas y califica el servicio.',
  trabajador: 'Configura tu perfil, envía ofertas a solicitudes de tu zona y gestiona tus trabajos.',
  supervisor: 'Revisa perfiles de trabajadores, realiza inspecciones, atiende reclamos y gestiona catálogos.',
  super_supervisor: 'Administra parámetros del sistema, cuentas internas, inspecciones y auditoría.',
};

@Component({
  selector: 'app-inicio',
  standalone: true,
  imports: [RouterLink, ResumenInspector, PrestadoresDestacados], 
  template: `
    <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
      <div>
        <h1 class="h3 mb-1">Hola, {{ auth.usuario()?.nombres }}</h1>
        <p class="text-muted mb-0">
          Función activa: <strong>{{ nombreRol() }}</strong> — {{ descripcionRol() }}
        </p>
      </div>
    </div>

    @if (auth.usuario()?.estado === 'suspendida') {
      <div class="alert alert-warning">
        Tu cuenta está suspendida: puedes consultar tus datos pero no ofertar ni aceptar trabajos hasta que termine la suspensión.
      </div>
    }

    @if (auth.rolActivo() === 'supervisor' || auth.rolActivo() === 'super_supervisor') {
      <app-resumen-inspector />
    }
    <app-prestadores-destacados />
    <div class="row g-3 mt-1">
      @for (item of accesos(); track item.ruta) {
        <div class="col-md-6 col-lg-4">
          <a class="card h-100 text-decoration-none text-reset shadow-sm" [routerLink]="item.ruta">
            <div class="card-body">
              <div class="fs-3 mb-2">{{ icono(item.ruta) }}</div>
              <h2 class="h5 card-title">{{ item.texto }}</h2>
              <p class="card-text text-muted small mb-0">{{ item.descripcion }}</p>
            </div>
          </a>
        </div>
      }
    </div>
  `,
})
export class Inicio {
  protected auth = inject(AuthService);

  protected nombreRol = computed(() => NOMBRE_ROL[this.auth.rolActivo()] ?? this.auth.rolActivo());
  protected descripcionRol = computed(() => DESCRIPCION_ROL[this.auth.rolActivo()] ?? '');
  protected accesos = computed(() => ACCESOS_POR_ROL[this.auth.rolActivo()] ?? []);

  protected icono(ruta: string): string {
    return ICONO[ruta] ?? '📌';
  }
}