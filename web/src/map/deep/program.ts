/** The flat map leaves its own settings for uploads behind. */
export function plainUploads(gl: WebGL2RenderingContext): void {
  gl.activeTexture(gl.TEXTURE0);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  for (const slot of [0, 1, 2, 3, 4, 5]) gl.bindSampler(slot, null);
}

/** A texture whose pixels are never smoothed. */
export function textureOf(gl: WebGL2RenderingContext, inner: number, width: number, height: number, format: number, type: number, data: ArrayBufferView | null): WebGLTexture {
  plainUploads(gl);
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, inner, width, height, 0, format, type, data as ArrayBufferView<ArrayBuffer> | null);
  for (const which of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, which, gl.NEAREST);
  for (const which of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, which, gl.CLAMP_TO_EDGE);
  return texture;
}

/** A shader pair and its settings. */
export class Program {
  readonly handle: WebGLProgram;
  readonly #gl: WebGL2RenderingContext;
  readonly #places = new Map<string, WebGLUniformLocation | null>();

  constructor(gl: WebGL2RenderingContext, vertex: string, fragment: string) {
    this.#gl = gl;
    this.handle = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(`The 3D map could not start: ${gl.getShaderInfoLog(shader)}`);
      gl.attachShader(this.handle, shader);
    }
    gl.linkProgram(this.handle);
    if (!gl.getProgramParameter(this.handle, gl.LINK_STATUS)) throw new Error(`The 3D map could not start: ${gl.getProgramInfoLog(this.handle)}`);
  }

  #place(name: string): WebGLUniformLocation | null {
    let place = this.#places.get(name);
    if (place === undefined) this.#places.set(name, (place = this.#gl.getUniformLocation(this.handle, name)));
    return place;
  }

  set(name: string, ...values: number[]): void {
    const place = this.#place(name);
    const gl = this.#gl;
    if (values.length === 1) gl.uniform1f(place, values[0]!);
    else if (values.length === 2) gl.uniform2f(place, values[0]!, values[1]!);
    else if (values.length === 3) gl.uniform3f(place, values[0]!, values[1]!, values[2]!);
    else gl.uniform4f(place, values[0]!, values[1]!, values[2]!, values[3]!);
  }

  whole(name: string, value: number): void {
    this.#gl.uniform1i(this.#place(name), value);
  }

  texture(name: string, slot: number, texture: WebGLTexture): void {
    const place = this.#place(name);
    if (!place) return;
    const gl = this.#gl;
    gl.activeTexture(gl.TEXTURE0 + slot);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.bindSampler(slot, null);
    gl.uniform1i(place, slot);
  }
}
