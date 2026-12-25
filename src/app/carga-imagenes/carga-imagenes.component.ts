import { Component, ElementRef, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { DomSanitizer, SafeUrl } from '@angular/platform-browser';
import { IScannerControls } from '@zxing/browser';
import { iniciarEscanerConAutofoco } from '../shared/barcode-scanner.util';
import { ETIQUETA_O_SCRIPT } from '../shared/sin-codigo.validator';
import Swal from 'sweetalert2';
import { IPalabraClave } from '../palabras-clave/models/palabra-clave.model';
import { IArchivoSeleccionado, ICompletarProducto, IEstadoCargaProducto, ITarjetaCaptura } from './models/carga-imagen.model';
import { CargaImagenesService } from './service/carga-imagenes.service';
import { AuthService } from '../auth/auth.service';

@Component({
  selector: 'app-carga-imagenes',
  templateUrl: './carga-imagenes.component.html',
  styleUrls: ['./carga-imagenes.component.scss']
})
export class CargaImagenesComponent implements OnInit, OnDestroy {

  @ViewChild('videoScanner') videoScanner!: ElementRef<HTMLVideoElement>;

  // Bandeja de selección: elegidas pero aún NO subidas. El usuario las revisa
  // (nombre, peso, miniatura) y decide; nada sale a la red hasta pulsar "Subir".
  seleccionadas: IArchivoSeleccionado[] = [];

  // Ya subidas — cada una es un producto borrador vivo en el back.
  tarjetas: ITarjetaCaptura[] = [];

  // Cuántos POST /subir-imagen siguen en vuelo. Es un contador, no un booleano:
  // al subir 10 fotos, la primera respuesta no debe apagar el indicador de las otras 9.
  enVuelo = 0;

  // Formulario de "completar borrador" — se abre sobre una tarjeta EXITOSO
  editando: ITarjetaCaptura | null = null;
  guardando = false;
  errorForm = '';
  form: ICompletarProducto = {};
  palabraClaveSel: IPalabraClave | null = null;

  // Escáner de código de barras (mismo patrón que variante/buscar/buscar.component.ts)
  escaneando = false;
  private controlesEscaner: IScannerControls | null = null;

  // productoId que siguen en PENDIENTE. Cuando queda vacío se detiene el polling.
  private pendientes = new Set<number>();
  private intervalo: any = null;

  constructor(
    private readonly svc: CargaImagenesService,
    private readonly sanitizer: DomSanitizer,
    public  readonly authService: AuthService
  ) {}

  ngOnInit(): void {
    this.cargarPendientes();
  }

  // Red de seguridad al entrar/recargar: trae TODOS los borradores vivos (PENDIENTE +
  // EXITOSO + FALLIDO). Antes esto era GET /v1/productos/admin/filtrar con
  // codigoGenerado=true + habilitado=false y luego /estado con esos ids; el problema es que
  // el borrador solo aparecía aquí mientras esos dos flags siguieran intactos, y cualquier
  // otra pantalla podía moverlos (guardar desde productos/add ponía habilitado='1'). Cuando
  // eso pasaba el borrador desaparecía de aquí — el único lugar donde se puede completar —
  // pero seguía saliendo en productos/buscar. Ahora el back decide qué es un borrador
  // (GET /v1/carga-imagenes/borradores) y esa es la única definición.
  private cargarPendientes(): void {
    this.svc.borradores().subscribe({
      next: estados => estados.forEach(r => {
        if (this.tarjetas.some(t => t.productoId === r.productoId)) { return; }
        this.tarjetas.push(this.aTarjeta(r, null, '', 'previo'));
        if (r.estadoImagen === 'PENDIENTE') {
          this.pendientes.add(r.productoId);
          this.arrancarPolling();
        }
      }),
      error: () => { /* no bloquea la captura — es solo un extra al entrar */ }
    });
  }

  ngOnDestroy(): void {
    this.detenerPolling();
    this.detenerEscaner();
    // Libera los ObjectURL de la bandeja; los de las tarjetas se liberan al quitarlas.
    this.seleccionadas.forEach(s => URL.revokeObjectURL(s.previewUrl));
  }

  // Peso legible: los archivos de cámara rondan los MB, no sirve verlos en bytes.
  formatoPeso(bytes: number): string {
    if (bytes < 1024) { return `${bytes} B`; }
    if (bytes < 1024 * 1024) { return `${(bytes / 1024).toFixed(0)} KB`; }
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  }

  // ---------- Selección (NO sube nada todavía) ----------

  async onArchivos(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const archivosElegidos = Array.from(input.files ?? []);
    // Se limpia el input para poder volver a elegir el mismo archivo si se quitó
    // de la bandeja (si no, el navegador no dispara `change` con el mismo valor).
    input.value = '';

    if (!archivosElegidos.length) { return; }

    // Un archivo que no es foto ya no entra a la bandeja (QA 2026-12-24): al subirlo, el back
    // creaba un borrador que luego quedaba en «Falló». El back también lo rechaza ahora.
    const sonFotos = await Promise.all(archivosElegidos.map(archivo => this.esFotoAceptada(archivo)));
    const noSonFotos = archivosElegidos.filter((_, posicion) => !sonFotos[posicion]).map(archivo => archivo.name);
    const files = archivosElegidos.filter((_, posicion) => sonFotos[posicion]);

    const repetidos: string[] = [];

    files.forEach(f => {
      const firma = this.firmaDe(f);
      // Una foto ya subida no se vuelve a subir (crearía un borrador duplicado),
      // y tampoco se duplica dentro de la propia bandeja de selección.
      if (this.tarjetas.some(t => t.firma === firma) ||
          this.seleccionadas.some(s => s.firma === firma)) {
        repetidos.push(f.name);
        return;
      }
      const objectUrl = URL.createObjectURL(f);
      this.seleccionadas.push({
        file: f,
        // Se sanea una sola vez aquí, no en el template: llamar a
        // bypassSecurityTrust… desde un binding devuelve un objeto nuevo en
        // cada ciclo de detección de cambios y Angular nunca deja de repintar.
        preview: this.sanitizer.bypassSecurityTrustUrl(objectUrl),
        previewUrl: objectUrl,
        nombre: f.name,
        tamano: f.size,
        firma,
        subiendo: false,
        error: ''
      });
    });

    if (noSonFotos.length) {
      Swal.fire({
        icon: 'warning',
        titleText: noSonFotos.length === 1 ? 'Ese archivo no es una foto' : `${noSonFotos.length} archivos no son fotos`,
        text: (noSonFotos.length === 1 ? `"${noSonFotos[0]}" no se agregó.` : 'No se agregaron.')
          + ' Solo se aceptan fotos JPG, PNG, GIF o WEBP.'
          + (repetidos.length ? ` Además, ${repetidos.length} ya estaba(n) en la lista o ya se habían subido.` : '')
      });
    } else if (repetidos.length) {
      Swal.fire({
        icon: 'info',
        title: 'Imagen repetida',
        text: repetidos.length === 1
          ? `"${repetidos[0]}" ya está en la lista o ya se subió — se omitió.`
          : `${repetidos.length} imágenes ya estaban en la lista o ya se habían subido y se omitieron.`
      });
    }
  }

  quitarSeleccionada(i: number): void {
    const s = this.seleccionadas[i];
    if (!s || s.subiendo) { return; }
    URL.revokeObjectURL(s.previewUrl);
    this.seleccionadas.splice(i, 1);
  }

  limpiarSeleccion(): void {
    if (this.enVuelo > 0) { return; }
    this.seleccionadas.forEach(s => URL.revokeObjectURL(s.previewUrl));
    this.seleccionadas = [];
  }

  get pesoTotal(): number {
    return this.seleccionadas.reduce((acc, s) => acc + s.tamano, 0);
  }

  get hayFallidasEnSeleccion(): boolean {
    return this.seleccionadas.some(s => !!s.error);
  }

  // ---------- Subida ----------

  // Sube TODA la bandeja. Cada archivo que entra bien sale de la lista;
  // el que falla se queda con su error, así la bandeja solo queda vacía
  // cuando de verdad subieron todas.
  subirTodas(): void {
    if (!this.seleccionadas.length || this.enVuelo > 0) { return; }
    // Copia: el array original se va mutando conforme cada subida termina.
    [...this.seleccionadas].forEach(s => this.subirUna(s));
  }

  // Reintenta solo las que quedaron con error, sin volver a mandar las que ya entraron.
  reintentarFallidas(): void {
    if (this.enVuelo > 0) { return; }
    [...this.seleccionadas].filter(s => !!s.error).forEach(s => this.subirUna(s));
  }

  private subirUna(sel: IArchivoSeleccionado): void {
    if (sel.subiendo) { return; }
    sel.subiendo = true;
    sel.error    = '';
    this.enVuelo++;

    this.svc.subirImagen(sel.file).subscribe({
      next: res => {
        this.enVuelo--;
        // Entró: pasa de la bandeja a la grilla de borradores. El preview se
        // reutiliza en la tarjeta (no se revoca aquí, la tarjeta lo sigue usando).
        this.tarjetas.unshift(this.aTarjeta(res, sel.preview, sel.previewUrl, sel.nombre, sel.firma, sel.file));
        const i = this.seleccionadas.indexOf(sel);
        if (i >= 0) { this.seleccionadas.splice(i, 1); }

        if (res.estadoImagen === 'PENDIENTE') {
          this.pendientes.add(res.productoId);
          this.arrancarPolling();
        }
      },
      error: err => {
        this.enVuelo--;
        sel.subiendo = false;
        // Se queda en la bandeja con su nombre, peso y miniatura visibles
        // para poder reintentarla sin volver a buscarla en el disco.
        sel.error = (err?.error?.mensaje ?? err?.error?.message) ?? 'No se pudo subir (error de red).';
      }
    });
  }

  // ---------- Polling de estado ----------

  private arrancarPolling(): void {
    if (this.intervalo) { return; }
    this.intervalo = setInterval(() => {
      if (this.pendientes.size === 0) { this.detenerPolling(); return; }
      this.svc.estado([...this.pendientes]).subscribe({
        next: items => items.forEach(item => {
          if (item.estadoImagen !== 'PENDIENTE') {
            this.pendientes.delete(item.productoId);
            this.aplicarEstado(item);
          }
        }),
        error: () => { /* reintenta en el siguiente tick */ }
      });
    }, 2500);
  }

  private detenerPolling(): void {
    if (this.intervalo) { clearInterval(this.intervalo); this.intervalo = null; }
  }

  private aplicarEstado(item: IEstadoCargaProducto): void {
    const t = this.tarjetas.find(x => x.productoId === item.productoId);
    if (!t) { return; }
    t.estadoImagen       = item.estadoImagen;
    t.imagenId           = item.imagenId;
    t.urlImagen          = item.urlImagen;
    t.mensajeErrorImagen = item.mensajeErrorImagen;
    t.reintentando       = false;
  }

  // Copia a la tarjeta lo que se acaba de mandar al back. Solo los campos presentes en el
  // body, que son los que el back realmente pisó: `limpiar()` ya quitó los vacíos y el back
  // trata un campo ausente como "no tocar", así que la tarjeta queda igual que la base.
  private aplicarCapturado(productoId: number, guardado: ICompletarProducto): void {
    const t = this.tarjetas.find(x => x.productoId === productoId);
    if (!t) { return; }
    if (guardado.nombre        !== undefined) { t.nombre       = guardado.nombre; }
    if (guardado.marca         !== undefined) { t.marca        = guardado.marca; }
    if (guardado.color         !== undefined) { t.color        = guardado.color; }
    if (guardado.precioCosto   !== undefined) { t.precioCosto  = guardado.precioCosto; }
    if (guardado.precioVenta   !== undefined) { t.precioVenta  = guardado.precioVenta; }
    if (guardado.precioRebaja  !== undefined) { t.precioRebaja = guardado.precioRebaja; }
    if (guardado.piezas        !== undefined) { t.piezas       = guardado.piezas; }
    if (guardado.contenido     !== undefined) { t.contenido    = guardado.contenido; }
    if (guardado.descripcion   !== undefined) { t.descripcion  = guardado.descripcion; }
    if (guardado.codigoBarras  !== undefined) { t.codigoBarras = guardado.codigoBarras; }
    if (guardado.palabraClaveId !== undefined) {
      t.palabraClaveId     = guardado.palabraClaveId;
      t.palabraClaveNombre = this.palabraClaveSel?.nombre ?? null;
    }
  }

  // ---------- Reintentar (solo tarjetas FALLIDO) ----------

  // Reintenta con la misma foto que falló, sin volver a buscarla en el celular.
  reintentarMisma(t: ITarjetaCaptura): void {
    if (t.archivo) { this.reintentarCon(t, t.archivo); }
  }

  async onReintentar(t: ITarjetaCaptura, event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file  = input.files?.[0];
    input.value = '';
    if (!file) { return; }
    if (!(await this.esFotoAceptada(file))) {
      Swal.fire({ icon: 'warning', titleText: 'Ese archivo no es una foto',
        text: 'Solo se aceptan fotos JPG, PNG, GIF o WEBP.' });
      return;
    }
    this.reintentarCon(t, file);
  }

  /**
   * Lee los primeros bytes del archivo: es JPG, PNG, GIF o WEBP, lo mismo que aceptan el back y el
   * micro de imágenes. No se confía en el nombre ni en el tipo que dice el navegador.
   */
  private async esFotoAceptada(archivo: File): Promise<boolean> {
    try {
      const cabecera = new Uint8Array(await archivo.slice(0, 12).arrayBuffer());
      const empiezaCon = (...firma: number[]) => firma.every((byte, posicion) => cabecera[posicion] === byte);
      const esJpg  = empiezaCon(0xFF, 0xD8, 0xFF);
      const esPng  = empiezaCon(0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A);
      const esGif  = empiezaCon(0x47, 0x49, 0x46, 0x38) && (cabecera[4] === 0x37 || cabecera[4] === 0x39) && cabecera[5] === 0x61;
      const esWebp = empiezaCon(0x52, 0x49, 0x46, 0x46) && cabecera[8] === 0x57 && cabecera[9] === 0x45
                  && cabecera[10] === 0x42 && cabecera[11] === 0x50;
      return esJpg || esPng || esGif || esWebp;
    } catch {
      return false;
    }
  }

  private reintentarCon(t: ITarjetaCaptura, file: File): void {
    t.reintentando = true;
    // Reutiliza el mismo producto/variante — no crea un borrador nuevo
    this.svc.reintentarImagen(t.productoId, file).subscribe({
      next: res => {
        t.firma         = this.firmaDe(file);
        t.nombreArchivo = file.name;
        t.archivo       = file;
        if (t.previewUrl) { URL.revokeObjectURL(t.previewUrl); }
        const objectUrl = URL.createObjectURL(file);
        t.previewUrl    = objectUrl;
        t.previewLocal  = this.sanitizer.bypassSecurityTrustUrl(objectUrl);
        this.aplicarEstado(res);
        t.reintentando = true; // sigue en PENDIENTE hasta que el polling confirme
        this.pendientes.add(t.productoId);
        this.arrancarPolling();
      },
      error: err => {
        t.reintentando = false;
        t.mensajeErrorImagen = (err?.error?.mensaje ?? err?.error?.message)
          ?? 'No se pudo reintentar la imagen.';
      }
    });
  }

  // ---------- Completar el borrador ----------

  // Reabre el borrador con lo que ya se guardó. Antes el formulario arrancaba siempre en
  // `{ piezas: 1 }`, así que después de "Guardar avance" —que sí persiste en el back— al
  // volver a abrir la misma tarjeta todo salía vacío y se leía como que no había guardado.
  // El código de barras autogenerado (BRD-...) sigue sin precargarse: el back lo manda como
  // null a propósito para que el campo quede libre y se capture el real.
  abrirForm(t: ITarjetaCaptura): void {
    if (t.estadoImagen !== 'EXITOSO') { return; }
    this.editando = t;
    this.errorForm = '';
    this.palabraClaveSel = t.palabraClaveId && t.palabraClaveNombre
      ? { id: t.palabraClaveId, nombre: t.palabraClaveNombre }
      : null;
    this.form = {
      nombre:         t.nombre        ?? undefined,
      marca:          t.marca         ?? undefined,
      color:          t.color         ?? undefined,
      precioCosto:    t.precioCosto   ?? undefined,
      precioVenta:    t.precioVenta   ?? undefined,
      precioRebaja:   t.precioRebaja  ?? undefined,
      // Un borrador nuevo nace sin piezas; el 1 es el default de captura de siempre.
      piezas:         t.piezas        ?? 1,
      contenido:      t.contenido     ?? undefined,
      descripcion:    t.descripcion   ?? undefined,
      codigoBarras:   t.codigoBarras  ?? undefined,
      palabraClaveId: t.palabraClaveId ?? undefined
    };
  }

  cerrarForm(): void {
    this.detenerEscaner();
    this.editando = null;
    this.form = {};
    this.errorForm = '';
    this.palabraClaveSel = null;
  }

  onPalabraClave(pc: IPalabraClave | null): void {
    this.palabraClaveSel = pc;
    this.form.palabraClaveId = pc?.id ?? undefined;
  }

  // Mismo formato que "Agregar producto" (add.component.ts): MMDDAAAA +
  // 5 dígitos aleatorios = 13 caracteres. Aquí es un botón puntual, no un
  // toggle — el borrador ya tiene su código temporal BRD-...; esto solo
  // rellena el campo del código REAL cuando el producto no trae uno propio
  // (ej. viene de una foto suelta sin empaque/etiqueta legible).
  generarCodigoBarras(): void {
    const now  = new Date();
    const mm   = String(now.getMonth() + 1).padStart(2, '0');
    const dd   = String(now.getDate()).padStart(2, '0');
    const yyyy = String(now.getFullYear());
    const rand = String(Math.floor(Math.random() * 100000)).padStart(5, '0');
    this.form.codigoBarras = `${mm}${dd}${yyyy}${rand}`;
  }

  // Escanea el código de barras real con la cámara (mismo patrón que
  // variante/buscar/buscar.component.ts → iniciarEscaner()) y lo escribe
  // directo en el campo del formulario de completar borrador.
  /** El código llegó del celular (botón «📱»): igual que si se hubiera escaneado con la cámara de esta pantalla. */
  alRecibirCodigoDelCelular(codigo: string): void {
    this.form.codigoBarras = codigo;
  }

  async iniciarEscaner(): Promise<void> {
    this.escaneando = true;
    await new Promise(r => setTimeout(r, 150));
    try {
      this.controlesEscaner = await iniciarEscanerConAutofoco(
        this.videoScanner.nativeElement,
        (result, _err, controls) => {
          if (result) {
            this.form.codigoBarras = result.getText();
            controls.stop();
            this.escaneando = false;
          }
        }
      );
    } catch {
      Swal.fire({ icon: 'error', title: 'No se pudo acceder a la cámara', text: 'Verifica que el navegador tiene permiso de cámara.' });
      this.escaneando = false;
    }
  }

  detenerEscaner(): void {
    this.controlesEscaner?.stop();
    this.controlesEscaner = null;
    this.escaneando = false;
  }

  guardarAvance(publicar: boolean): void {
    if (!this.editando || this.guardando) { return; }
    const problema = this.problemaDelFormulario(publicar);
    if (problema) {
      this.errorForm = problema;
      return;
    }
    this.guardando = true;
    this.errorForm = '';

    const productoId = this.editando.productoId;
    const body: ICompletarProducto = { ...this.limpiar(this.form) };
    if (publicar) { body.habilitar = true; }

    this.svc.completar(productoId, body).subscribe({
      next: () => {
        this.guardando = false;
        // La tarjeta se queda con lo que acaba de entrar al back. Sin esto el avance solo
        // se veía después de recargar la pantalla (que es cuando /borradores lo trae de
        // vuelta): al reabrir la tarjeta en la misma sesión el formulario salía en blanco.
        this.aplicarCapturado(productoId, body);
        // Al publicar, el borrador deja de ser un pendiente: se saca de la
        // grilla local de inmediato en vez de esperar a que el usuario
        // navegue a otra pantalla y regrese para que "desaparezca".
        if (publicar) {
          const t = this.tarjetas.find(x => x.productoId === productoId);
          if (t?.previewUrl) { URL.revokeObjectURL(t.previewUrl); }
          this.tarjetas = this.tarjetas.filter(x => x.productoId !== productoId);
        }
        Swal.fire({
          icon: 'success',
          title: publicar ? 'Producto publicado' : 'Avance guardado',
          text: publicar
            ? 'El producto ya está habilitado y visible en la tienda.'
            : 'Puedes seguir llenando el resto de los campos cuando quieras.',
          timer: publicar ? undefined : 1600,
          showConfirmButton: publicar
        });
        if (publicar) { this.cerrarForm(); }
      },
      error: err => {
        this.guardando = false;
        this.errorForm = (err?.error?.mensaje ?? err?.error?.message)
          ?? 'No se pudo guardar. Revisa los datos e intenta de nuevo.';
      }
    });
  }

  /**
   * QA 2026-12-17: se publicó un borrador con <script> en el nombre y precio de venta -$10. Las mismas
   * reglas que el back (CargaImagenesServiceImpl): textos sin código y números sin negativos siempre;
   * al publicar, además, nombre, precio de venta mayor a $0 y descuento menor al de venta. El avance
   * se puede guardar a medias. Regresa el aviso, o '' si todo está bien.
   */
  private problemaDelFormulario(publicar: boolean): string {
    const textos: [string | null | undefined, string][] = [
      [this.form.nombre, 'El nombre'],
      [this.form.marca, 'La marca'],
      [this.form.color, 'El color'],
      [this.form.contenido, 'El contenido'],
      [this.form.descripcion, 'La descripción'],
      [this.form.codigoBarras, 'El código de barras']
    ];
    const textoConCodigo = textos.find(([texto]) => typeof texto === 'string' && ETIQUETA_O_SCRIPT.test(texto));
    if (textoConCodigo) {
      return `${textoConCodigo[1]} no puede llevar código. Escribe solo el texto.`;
    }
    const numeros: [number | null | undefined, string][] = [
      [this.form.precioCosto, 'El precio costo'],
      [this.form.precioVenta, 'El precio de venta'],
      [this.form.precioRebaja, 'El precio rebaja'],
      [this.form.piezas, 'El número de piezas']
    ];
    const numeroNegativo = numeros.find(([numero]) => numero != null && Number(numero) < 0);
    if (numeroNegativo) {
      return `${numeroNegativo[1]} no puede ser negativo.`;
    }
    if (!publicar) { return ''; }
    if (!this.form.nombre?.trim()) {
      return 'Para publicar, escribe el nombre del producto.';
    }
    const precioDeVenta = Number(this.form.precioVenta ?? 0);
    if (!(precioDeVenta > 0)) {
      return 'Para publicar, el precio de venta tiene que ser mayor a $0.';
    }
    const precioConDescuento = Number(this.form.precioRebaja ?? 0);
    if (precioConDescuento > 0 && precioConDescuento >= precioDeVenta) {
      return `El precio rebaja tiene que ser menor al de venta ($${precioDeVenta.toFixed(2)}). Déjalo en 0 si no lleva descuento.`;
    }
    return '';
  }

  // ---------- Utilidades ----------

  // Borra el borrador para siempre (producto + variante + imagen) — antes solo sacaba la
  // tarjeta del array local, así que "reaparecía" en el siguiente GET /fallidas porque el
  // producto seguía vivo en la base. Ahora sí es permanente, por eso pide confirmación.
  quitarTarjeta(t: ITarjetaCaptura): void {
    Swal.fire({
      icon: 'warning',
      title: '¿Descartar este borrador?',
      text: 'Se borra el producto, su artículo y la imagen para siempre — no se puede deshacer.',
      showCancelButton: true,
      confirmButtonText: 'Sí, descartar',
      cancelButtonText: 'Cancelar'
    }).then(res => {
      if (!res.isConfirmed) { return; }

      this.svc.descartar(t.productoId).subscribe({
        next: () => {
          this.pendientes.delete(t.productoId);
          if (t.previewUrl) { URL.revokeObjectURL(t.previewUrl); }
          this.tarjetas = this.tarjetas.filter(x => x.productoId !== t.productoId);
        },
        error: err => {
          // El back responde 400 si el producto ya tiene código de barras real
          // (ya no es un borrador) — protección para no borrar algo ya completado.
          Swal.fire({
            icon: 'error',
            title: 'No se pudo descartar',
            text: (err?.error?.mensaje ?? err?.error?.message) ?? 'Intenta de nuevo.'
          });
        }
      });
    });
  }

  get totalExitosas(): number { return this.tarjetas.filter(t => t.estadoImagen === 'EXITOSO').length; }
  get totalFallidas(): number { return this.tarjetas.filter(t => t.estadoImagen === 'FALLIDO').length; }
  get totalPendientes(): number { return this.tarjetas.filter(t => t.estadoImagen === 'PENDIENTE').length; }

  private firmaDe(f: File): string { return `${f.name}|${f.size}|${f.lastModified}`; }

  private aTarjeta(r: IEstadoCargaProducto, preview: SafeUrl | null, previewUrl: string,
                   nombre: string, firma = '', archivo: File | null = null): ITarjetaCaptura {
    return { ...r, previewLocal: preview, previewUrl, nombreArchivo: nombre, firma, archivo, reintentando: false };
  }

  // Quita campos vacíos: el back interpreta null como "no tocar este campo"
  private limpiar(f: ICompletarProducto): ICompletarProducto {
    const out: any = {};
    Object.entries(f).forEach(([k, v]) => {
      if (v !== null && v !== undefined && v !== '') { out[k] = v; }
    });
    return out;
  }
}
