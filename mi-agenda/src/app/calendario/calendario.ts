import {
  Component,
  signal,
  computed,
  ChangeDetectionStrategy,
  OnInit,
  LOCALE_ID
} from '@angular/core';

import {
  CommonModule,
  DatePipe,
  registerLocaleData
} from '@angular/common';

import { FormsModule } from '@angular/forms';
import { Router, RouterOutlet, RouterLink, RouterLinkActive } from '@angular/router';
import { HttpClient, HttpClientModule } from '@angular/common/http';

import localeEsAr from '@angular/common/locales/es-AR';
import { EventosService } from '../services/eventos.service';
import { TareasService } from '../services/tareas.service';


registerLocaleData(localeEsAr, 'es-AR');

type ViewMode = 'month' | 'week';

interface CalendarDay {
  date: Date;
  isCurrentMonth: boolean;
  isToday: boolean;
}

interface CalendarEvent {
  id: number;
  titulo: string;
  fecha_inicio: string;
  fecha_fin?: string;
  descripcion?: string;
  etiqueta?: string;
}

interface CalendarTarea {
  id: number;
  titulo: string;
  fecha_inicio: string;
  fecha_fin?: string;
  descripcion?: string;
  etiqueta?: string;
}


function getStartOfWeek(date: Date): Date {
  const d = new Date(date);
  let day = d.getDay(); // 0 (Dom) a 6 (Sáb)
  day = day === 0 ? 6 : day - 1; 
  
  const diff = d.getDate() - day; // Ajusta la fecha al Lunes
  d.setDate(diff);
  d.setHours(0, 0, 0, 0);
  return d;
}
// 

@Component({
  selector: 'app-calendario',
  standalone: true,
  imports: [CommonModule, FormsModule, HttpClientModule, RouterOutlet, RouterLink, RouterLinkActive],
  providers: [
    DatePipe,
    { provide: LOCALE_ID, useValue: 'es-AR' }
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './calendario.html',
  styleUrls: ['./calendario.css']
})
export class CalendarioComponent implements OnInit {



  // ✅ 1. Propiedad computada para filtrar EVENTOS del día seleccionado
  eventosDelDia = computed(() => {
    const selected = this.selectedDate();
    if (!selected) return []; // Si no hay fecha seleccionada, array vacío

    return this.eventos().filter(e => {
      // Aseguramos compatibilidad con tu formato de fecha (YYYY-MM-DD HH:mm:ss o ISO)
      const fechaEvento = new Date(e.fecha_inicio);
      return this.isSameDay(fechaEvento, selected);
    });
  });

  // ✅ 2. Propiedad computada para filtrar TAREAS del día seleccionado
  tareasDelDia = computed(() => {
    const selected = this.selectedDate();
    if (!selected) return [];

    return this.tareas().filter(t => {
      const fechaTarea = new Date(t.fecha_inicio);
      return this.isSameDay(fechaTarea, selected);
    });
  });


  viewMode = signal<ViewMode>('month');
  current = signal<Date>(new Date());
  modalSeleccionOpen = signal(false);
  selectedDate = signal<Date | null>(null);

  // ✅ Propiedad para la búsqueda
  searchTerm = signal<string>('');

  // ✅ Propiedad computada para verificar si hay búsqueda activa
  isSearching = computed(() => this.searchTerm().trim().length > 0);

  // ✅ Propiedad computada para resultados de búsqueda
  searchResults = computed(() => {
    const term = this.searchTerm().trim().toLowerCase();
    if (!term) return [];

    const eventosFiltrados = this.eventos().filter(e =>
      e.titulo.toLowerCase().includes(term)
    ).map(e => ({ ...e, tipo: 'evento' as const }));

    const tareasFiltradas = this.tareas().filter(t =>
      t.titulo.toLowerCase().includes(term)
    ).map(t => ({ ...t, tipo: 'tarea' as const }));

    return [...eventosFiltrados, ...tareasFiltradas];
  });

  // Meses actuales para navegación en modales
  currentMonthEventos = signal<Date>(new Date());
  currentMonthTareas = signal<Date>(new Date());

  // ✅ Modificado: Empieza en Lunes, termina en Domingo y sin acento en Miercoles
  readonly dayNames = ['Lun', 'Mar', 'Mie', 'Jue', 'Vie', 'Sáb', 'Dom'];

  eventos = signal<CalendarEvent[]>([]);
  modalEventosOpen = signal(false);
  modalAgregarEventoOpen = signal(false);
  agregandoEvento = signal(false);
  editandoEvento = signal<number | null>(null);

  eventoTitulo = '';
  eventoFecha = '';
  eventoDescripcion = '';

  //hora
  eventoHoraInicio = ''; // Inicializado a cadena vacía
  eventoHoraFin = ''; // Inicializado a cadena vacía
  eventoTodoElDia = true; // Por defecto es 'Todo el día'


  tareaHoraInicio = ''; // Inicializado a cadena vacía
  tareaHoraFin = ''; // Inicializado a cadena vacía
  tareaTodoElDia = true; // Por defecto es 'Todo el día'

  tareas = signal<CalendarTarea[]>([]);
  modalTareasOpen = signal(false);
  modalAgregarTareaOpen = signal(false);
  agregandoTarea = signal(false);
  editandoTarea = signal<number | null>(null);

  tareaTitulo = '';
  tareaFecha = '';
  tareaDescripcion = '';

  // 
  // Lógica para la vista semanal (inicia en Lunes)
  // 
  weekDays = computed<CalendarDay[]>(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // Usa la función ajustada para obtener el Lunes
    const startDate = getStartOfWeek(this.current());

    const days: CalendarDay[] = [];
    const currentMonth = this.current().getMonth();

    for (let i = 0; i < 7; i++) {
      const date = new Date(startDate);
      date.setDate(startDate.getDate() + i);

      days.push({
        date,
        isCurrentMonth: date.getMonth() === currentMonth,
        isToday: date.getTime() === today.getTime()
      });
    }

    return days;
  });

  // 
  // Lógica para la vista mensual (inicia en Lunes)
  // 
  monthGrid = computed<CalendarDay[]>(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const currentDate = this.current();
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();

    const firstDay = new Date(year, month, 1);
    
    // ✅ Ajuste para que la cuadrícula inicie en Lunes
    let startDayOfWeek = firstDay.getDay(); // 0=Dom, 1=Lun, ..., 6=Sáb
    startDayOfWeek = startDayOfWeek === 0 ? 6 : startDayOfWeek - 1; // 0 desfase para Lun, 6 desfase para Dom

    const startDate = new Date(firstDay);
    startDate.setDate(firstDay.getDate() - startDayOfWeek);

    const days: CalendarDay[] = [];
    const total = 35;

    for (let i = 0; i < total; i++) {
      const date = new Date(startDate);
      date.setDate(startDate.getDate() + i);

      days.push({
        date,
        isCurrentMonth: date.getMonth() === month,
        isToday: date.getTime() === today.getTime()
      });
    }

    return days;
  });

  constructor(
    private datePipe: DatePipe,
    public router: Router,
    private http: HttpClient,
    private eventosService: EventosService,
    private tareasService: TareasService
  ) {}

  ngOnInit(): void {
    this.cargarEventos();
    this.cargarTareas();
  }
  
  // MÉTODOS DE NAVEGACIÓN Y VISTA
  setViewMode(mode: ViewMode) {
    this.viewMode.set(mode);
  }

  navigate(direction: -1 | 1) {
    const newDate = new Date(this.current());
    
    if (this.viewMode() === 'month') {
      newDate.setMonth(newDate.getMonth() + direction);
    } else { // 'week'
      // Navega 7 días
      newDate.setDate(newDate.getDate() + (direction * 7));
    }
    this.current.set(newDate);
  }

  setToday() {
    this.current.set(new Date());
  }

  // 
  // MÉTODOS DE CONTADOR
  // 
  isSameDay(d1: Date, d2: Date): boolean {
    return d1.getFullYear() === d2.getFullYear() &&
           d1.getMonth() === d2.getMonth() &&
           d1.getDate() === d2.getDate();
  }

  countEvents(date: Date): number {
    return this.eventos().filter(e => {
      const eventDate = new Date(e.fecha_inicio); 
      return this.isSameDay(eventDate, date);
    }).length;
}

countTareas(date: Date): number {
    return this.tareas().filter(t => {
      const tareaDate = new Date(t.fecha_inicio);
      return this.isSameDay(tareaDate, date);
    }).length;
}

  cargarEventos() {
    this.eventosService.getAll().subscribe({
      next: (data) => this.eventos.set(data),
      error: (err) => console.error('ERROR cargando eventos:', err)
    });
  }

  cargarTareas() {
    this.tareasService.getAllT().subscribe({
      next: (data) => this.tareas.set(data),
      error: (err) => console.error('ERROR cargando tareas:', err)
    });
  }

  // Eventos filtrados por mes actual en modal
  eventosFiltrados = computed(() => {
    const currentMonth = this.currentMonthEventos();
    return this.eventos().filter(e => {
      const eventDate = new Date(e.fecha_inicio.split('T')[0]);
      return eventDate.getFullYear() === currentMonth.getFullYear() &&
             eventDate.getMonth() === currentMonth.getMonth();
    });
  });

  // Tareas filtradas por mes actual en modal
  tareasFiltradas = computed(() => {
    const currentMonth = this.currentMonthTareas();
    return this.tareas().filter(t => {
      const tareaDate = new Date(t.fecha_inicio);
      return tareaDate.getFullYear() === currentMonth.getFullYear() &&
             tareaDate.getMonth() === currentMonth.getMonth();
    });
  });

  // Navegación de meses en modales
  navigateMonthEventos(direction: -1 | 1) {
    const newDate = new Date(this.currentMonthEventos());
    newDate.setMonth(newDate.getMonth() + direction);
    this.currentMonthEventos.set(newDate);
  }

  navigateMonthTareas(direction: -1 | 1) {
    const newDate = new Date(this.currentMonthTareas());
    newDate.setMonth(newDate.getMonth() + direction);
    this.currentMonthTareas.set(newDate);
  }

  openEventosModalList() {
    this.modalEventosOpen.set(true);
    this.modalTareasOpen.set(false);
    this.modalSeleccionOpen.set(false);
    this.cancelarFormularioEvento(false);
    this.selectedDate.set(null);
  }

  closeEventosModal() {
    this.modalEventosOpen.set(false);
    this.cancelarFormularioEvento(false);
  }

  openAgregarEventoModal() {
    this.modalAgregarEventoOpen.set(true);
    this.modalEventosOpen.set(false);
    this.modalTareasOpen.set(false);
    this.modalSeleccionOpen.set(false);
    this.startAgregarEvento();
  }

  closeAgregarEventoModal() {
    this.modalAgregarEventoOpen.set(false);
    this.cancelarFormularioEvento(false);
  }

  startAgregarEvento(dateToPreload?: Date | null) {
    this.agregandoEvento.set(true);
    this.editandoEvento.set(null);
    this.eventoTitulo = '';
    const date = dateToPreload || new Date();
    this.eventoFecha = this.datePipe.transform(date, 'yyyy-MM-dd') || '';
    this.eventoDescripcion = '';
    //hora

  }

  startEditarEvento(id: number) {
  const evt = this.eventos().find(e => e.id === id);
  if (!evt) return;

  this.agregandoEvento.set(false);
  this.editandoEvento.set(id);

  this.eventoTitulo = evt.titulo;

  // Extraer fecha y hora del formato Y-m-d H:i:s
  if (evt.fecha_inicio.includes('T')) {
    const [fecha, hora] = evt.fecha_inicio.split('T');
    this.eventoFecha = fecha;
    this.eventoHoraInicio = hora?.slice(0, 5) || '';
  } else {
    const [fecha, hora] = evt.fecha_inicio.split(' ');
    this.eventoFecha = fecha;
    this.eventoHoraInicio = hora?.slice(0, 5) || '';
  }

  if (evt.fecha_fin) {
    if (evt.fecha_fin.includes('T')) {
      const [fecha, hora] = evt.fecha_fin.split('T');
      this.eventoHoraFin = hora?.slice(0, 5) || '';
    } else {
      const [fecha, hora] = evt.fecha_fin.split(' ');
      this.eventoHoraFin = hora?.slice(0, 5) || '';
    }
  } else {
    this.eventoHoraFin = '';
  }

  this.eventoDescripcion = evt.descripcion || '';

  // Si no hay hora, es "todo el día"
  this.eventoTodoElDia = !this.eventoHoraInicio;
}

  cancelarFormularioEvento(close = true) {
    this.agregandoEvento.set(false);
    this.editandoEvento.set(null);
    this.eventoTitulo = '';
    this.eventoFecha = '';
    this.eventoDescripcion = '';
  // ✅ Resetear nuevos campos
    this.eventoHoraInicio = '';
    this.eventoHoraFin = '';
    this.eventoTodoElDia = true;
    if (close) this.modalEventosOpen.set(false);
  }

  // calendario3.txt (Parte TypeScript)

  guardarEvento() {
  if (!this.eventoTitulo.trim() || !this.eventoFecha) {
    console.warn('Completar título y fecha');
    return;
  }

  // ✅ Función auxiliar para convertir formato Angular → Laravel
  const formatearFecha = (fecha: string, hora: string | undefined, todoElDia: boolean): string => {
    // Angular da: "2025-11-12" y "16:45" o vacío
    // Laravel espera: "2025-11-12 16:45:00"
    const horaFinal = (!todoElDia && hora) ? `${hora}:00` : '00:00:00';
    return `${fecha} ${horaFinal}`;
  };

  const data = {
    titulo: this.eventoTitulo.trim(),
    descripcion: this.eventoDescripcion,
    fecha_inicio: formatearFecha(this.eventoFecha, this.eventoHoraInicio, this.eventoTodoElDia),
    fecha_fin: this.eventoHoraFin
      ? formatearFecha(this.eventoFecha, this.eventoHoraFin, this.eventoTodoElDia)
      : formatearFecha(this.eventoFecha, this.eventoHoraInicio, this.eventoTodoElDia)
  };

  console.log('📤 Enviando evento:', data);

  // ✅ Si está editando
  if (this.editandoEvento() !== null) {
    const id = this.editandoEvento()!;
    this.eventosService.update(id, data).subscribe({
      next: (actualizado) => {
        this.eventos.update(prev => prev.map(e => e.id === id ? actualizado : e));
        this.cancelarFormularioEvento();
      },
      error: (err) => console.error('Error actualizando evento', err)
    });
  } 
  // ✅ Si está creando
  else {
    this.eventosService.create(data as any).subscribe({
      next: (nuevo) => {
        this.eventos.update(prev => [...prev, nuevo]);
        this.cancelarFormularioEvento();
      },
      error: (err) => console.error('Error creando evento', err)
    });
  }
  }
//_---------------------------------
  guardarTarea() {
    if (!this.tareaTitulo.trim() || !this.tareaFecha) {
      console.warn('Completar título y fecha');
      return;
    }

    // ✅ Función auxiliar para convertir formato Angular → Laravel
    const formatearFecha = (fecha: string, hora: string | undefined, todoElDia: boolean): string => {
      // Angular da: "2025-11-12" y "16:45" o vacío
      // Laravel espera: "2025-11-12 16:45:00"
      const horaFinal = (!todoElDia && hora) ? `${hora}:00` : '00:00:00';
      return `${fecha} ${horaFinal}`;
    };

    const data = {
      titulo: this.tareaTitulo.trim(),
      descripcion: this.tareaDescripcion,
      fecha_inicio: formatearFecha(this.tareaFecha, this.tareaHoraInicio, this.tareaTodoElDia),
      fecha_fin: this.tareaHoraFin
        ? formatearFecha(this.tareaFecha, this.tareaHoraFin, this.tareaTodoElDia)
        : formatearFecha(this.tareaFecha, this.tareaHoraInicio, this.tareaTodoElDia)
    };

    console.log('📤 Enviando Tarea', data);

    // ✅ Si está editando
    if (this.editandoTarea() !== null) {
      const id = this.editandoTarea()!;
      this.tareasService.update(id, data).subscribe({
        next: (actualizado) => {
          this.tareas.update(prev => prev.map(t => t.id === id ? actualizado : t));
          this.cancelarFormularioTarea();
        },
        error: (err) => console.error('Error actualizando tarea', err)
      });
    }

    // ✅ Si está creando
    else {
      this.tareasService.create(data as any).subscribe({
        next: (nuevo) => {
          this.tareas.update(prev => [...prev, nuevo]);
          this.cancelarFormularioTarea();
        },
        error: (err) => console.error('Error creando tarea', err)
      });
    }
  }
//-----------------------------------


  eliminarEvento(id: number) {
    if (!window.confirm('¿Eliminar este evento?')) return;

    this.eventosService.delete(id).subscribe({
      next: () => this.eventos.update(prev => prev.filter(e => e.id !== id))
    });

    if (this.editandoEvento() === id) this.cancelarFormularioEvento();
  }

  openTareasModalList() {
    this.modalTareasOpen.set(true);
    this.modalEventosOpen.set(false);
    this.modalSeleccionOpen.set(false);
    this.cancelarFormularioTarea(false);
    this.selectedDate.set(null);
  }

  closeTareasModal() {
    this.modalTareasOpen.set(false);
  }

  openAgregarTareaModal() {
    this.modalAgregarTareaOpen.set(true);
    this.modalEventosOpen.set(false);
    this.modalTareasOpen.set(false);
    this.modalSeleccionOpen.set(false);
    this.startAgregarTarea();
  }

  closeAgregarTareaModal() {
    this.modalAgregarTareaOpen.set(false);
    this.cancelarFormularioTarea(false);
  }

  startAgregarTarea(dateToPreload?: Date | null) {
    this.agregandoTarea.set(true);
    this.editandoTarea.set(null);

    const date = dateToPreload || new Date();

    this.tareaTitulo = '';
    this.tareaDescripcion = '';
    this.tareaFecha = this.datePipe.transform(date, 'yyyy-MM-dd') || '';

    this.tareaTodoElDia = true;
  }

  startEditarTarea(id: number) {
    const tar = this.tareas().find(e => e.id === id);
    if (!tar) return;

    this.agregandoTarea.set(false);
    this.editandoTarea.set(id);

    this.tareaTitulo = tar.titulo;

    // Extraer fecha y hora del formato Y-m-d H:i:s
    if (tar.fecha_inicio.includes('T')) {
      const [fecha, hora] = tar.fecha_inicio.split('T');
      this.tareaFecha = fecha;
      this.tareaHoraInicio = hora?.slice(0, 5) || '';
    } else {
      const [fecha, hora] = tar.fecha_inicio.split(' ');
      this.tareaFecha = fecha;
      this.tareaHoraInicio = hora?.slice(0, 5) || '';
    }

    if (tar.fecha_fin) {
      if (tar.fecha_fin.includes('T')) {
        const [fecha, hora] = tar.fecha_fin.split('T');
        this.tareaHoraFin = hora?.slice(0, 5) || '';
      } else {
        const [fecha, hora] = tar.fecha_fin.split(' ');
        this.tareaHoraFin = hora?.slice(0, 5) || '';
      }
    } else {
      this.tareaHoraFin = '';
    }

    this.tareaDescripcion = tar.descripcion || '';

    // Si no hay hora, es "todo el día"
    this.tareaTodoElDia = !this.tareaHoraInicio;
}

  cancelarFormularioTarea(close = true) {
    this.agregandoTarea.set(false);
    this.editandoTarea.set(null);
    this.tareaTitulo = '';
    this.tareaFecha = '';
    this.tareaDescripcion = '';

    if (close) this.modalTareasOpen.set(false);
  }
/*
  guardarTarea() {
    const fechaCompleta = (!this.tareaTodoElDia && this.tareaHora)
      ? `${this.tareaFecha}T${this.tareaHora}:00`
      : `${this.tareaFecha}T00:00:00`;

    const data = {
      titulo: this.tareaTitulo.trim(),
      descripcion: this.tareaDescripcion,
      fecha_limite: fechaCompleta
    };

    if (!data.titulo || !data.fecha_limite) {
      console.warn('Completar título y fecha');
      return;
    }

    if (this.editandoTarea() !== null) {
      this.tareasService.actualizarTarea(this.editandoTarea()!, data).subscribe({
        next: () => {
          this.cargarTareas();
          this.cancelarFormularioTarea();
        },
        error: (err) => console.error('Error editando tarea', err)
      });
    } else {
      this.tareasService.crearTarea(data).subscribe({
        next: () => {
          this.cargarTareas();
          this.cancelarFormularioTarea();
        },
        error: (err) => console.error('Error creando tarea', err)
      });
    }
  }
*/
  eliminarTarea(id: number) {
    if (!window.confirm('¿Eliminar esta tarea?')) return;

    this.tareasService.delete(id).subscribe({
      next: () => this.tareas.update(prev => prev.filter(e => e.id !== id))
    });

    if (this.editandoTarea() === id) this.cancelarFormularioTarea();
  }

  openSelectionModal(date: Date) {
    this.selectedDate.set(date);
    this.modalSeleccionOpen.set(true);
    this.modalEventosOpen.set(false);
    this.modalTareasOpen.set(false);
  }

  closeSelectionModal() {
    this.modalSeleccionOpen.set(false);
    this.selectedDate.set(null);
  }

  addNewEvent() {
    this.closeSelectionModal();
    this.modalEventosOpen.set(true);
    this.startAgregarEvento(this.selectedDate());
  }

  addNewTask() {
    this.closeSelectionModal();
    this.modalTareasOpen.set(true);
    this.startAgregarTarea(this.selectedDate());
  }

  logout() {
    // Lógica de logout simulada (a completar según tu autenticación)
    console.log("Cerrando sesión...");
    this.router.navigate(['/login']);
  }

  // ✅ Método para limpiar búsqueda
  clearSearch() {
    this.searchTerm.set('');
  }
}
