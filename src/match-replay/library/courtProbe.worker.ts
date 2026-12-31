// Never create a second context on the page or send adapter information
// anywhere. Dispose this tiny worker context before enabling the arena.
let accelerated:boolean|undefined;
try {
  const gl=new OffscreenCanvas(1,1).getContext('webgl2',{failIfMajorPerformanceCaveat:true});
  if(gl) {
    const debug=gl.getExtension('WEBGL_debug_renderer_info');
    const info=debug?gl.getParameter(debug.UNMASKED_RENDERER_WEBGL):'';
    accelerated=!/swiftshader|llvmpipe|software rasterizer|softpipe|microsoft basic render/i.test(info);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  } else accelerated=false;
} catch { /* OffscreenCanvas can be absent even when the page supports WebGL. */ }
postMessage(accelerated);
export {};
