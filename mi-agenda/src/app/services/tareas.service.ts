import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable } from 'rxjs';

export interface Tarea {
  id: number;
  titulo: string;
  descripcion?: string;
  fecha_inicio: string;
  fecha_fin?: string;
  etiqueta?: string;

}
@Injectable({
  providedIn: 'root'
})
export class TareasService {

  private apiUrl = 'http://localhost:8000/api/tareas';

  constructor(private http: HttpClient) {}

  private getHeaders() {
    const token = localStorage.getItem('token');
    return {
      headers: new HttpHeaders({
        Authorization: `Bearer ${token}`
      })
    };
  }

  getAllT(): Observable<Tarea[]> {
    return this.http.get<Tarea[]>(this.apiUrl)
  }

  getTarea(id: number): Observable<any> {
    return this.http.get(`${this.apiUrl}/${id}`, this.getHeaders());
  }

  create(data: Partial<Tarea>): Observable<Tarea> {
      return this.http.post<Tarea>(this.apiUrl, data);
    }
  
    update(id: number, data: Partial<Tarea>): Observable<Tarea> {
      return this.http.put<Tarea>(`${this.apiUrl}/${id}`, data);
    }
  
    delete(id: number): Observable<any> {
      return this.http.delete(`${this.apiUrl}/${id}`);
    }
}
