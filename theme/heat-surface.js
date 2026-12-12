// The vertex shader samples the same three Gaussian pulses as the probe.
// Height encodes temperature above the plate, not mechanical displacement.
function createHeatSurface(canvas) {
  const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,depth:true});
  if (!gl) return null;
  const vertex=`#version 300 es
    in vec3 point;
    uniform vec4 source[3];
    uniform vec4 basis;
    uniform vec3 origin;
    out vec2 uv;
    out float heat;
    out float side;
    out vec3 normal;
    void main() {
      uv=point.xy;
      side=point.z;
      vec2 slope=vec2(0);
      heat=0.;
      for(int k=0;k<3;k++) {
        vec2 d=uv-source[k].xy,lo=uv+source[k].xy,hi=lo-2.;
        float q=source[k].z;
        vec2 g=exp(-q*d*d),a=exp(-q*lo*lo),b=exp(-q*hi*hi);
        vec2 shape=max(g-a-b,vec2(0.));
        heat+=source[k].w*shape.x*shape.y;
        slope-=2.*q*source[k].w*(d*g-lo*a-hi*b)*shape.yx;
      }
      normal=normalize(vec3(-slope*.42,1.));
      float height=mix(heat,-.066,side);
      vec2 pixel=origin.xy+mat2(basis)*(uv-.5)-vec2(0.,origin.z*height);
      // On an orthographic viewing ray the highest intersection is nearest.
      gl_Position=vec4(pixel.x/325.-1.,1.-pixel.y/235.,-height*.73,1.);
    }`;
  const fragment=`#version 300 es
    precision highp float;
    in vec2 uv;
    in float heat;
    in float side;
    in vec3 normal;
    out vec4 pixel;
    uniform vec2 azimuth;
    uniform float density;
    // Use the same stops for the small CPU renderer and the temperature probe.
    uniform vec3 ramp[8];
    float isoline(float v) {
      float w=max(fwidth(v),.0001);
      return (1.-smoothstep(.0,w*.55*density,abs(fract(v+.5)-.5)))*min(1.,.45/w);
    }
    void main(){
      float value=clamp(heat*7.,0.,6.999);
      int j=int(value);
      vec3 rgb=mix(ramp[j],ramp[j+1],fract(value));
      vec3 n=normalize(normal);
      vec3 light=normalize(vec3(-.65,-.6,1.4));
      float diffuse=dot(n,light);
      float rim=pow(1.-max(n.z,0.),2.);
      rgb*=.87+.20*diffuse;
      rgb+=vec3(.075,.095,.13)*rim;
      rgb+=vec3(.14,.11,.07)*pow(max(0.,dot(n,normalize(vec3(-.35,-.42,1.)))),14.);
      // Fine isotherms emphasize spreading, while the reference mesh stays quiet.
      float contour=isoline(heat*14.)*smoothstep(.02,.055,heat);
      float mesh=max(isoline(uv.x*24.),isoline(uv.y*24.));
      rgb=mix(rgb,vec3(.94,.99,1.),.16*mesh+.62*contour);
      vec2 edge=min(uv,1.-uv);
      if(side>0.) {
        float lightSide=edge.x<edge.y?abs(azimuth.x):abs(azimuth.y);
        rgb=mix(vec3(.06,.20,.32),vec3(.33,.60,.68),lightSide*.8+side*.2);
        rgb=mix(rgb,vec3(.78,.94,.95),1.-smoothstep(0.,.18,side));
        rgb=mix(rgb,vec3(.96,.64,.34),1.-smoothstep(.03,.12,abs(side-.73)));
      } else {
        vec2 border=smoothstep(vec2(0.),fwidth(uv)*density,edge);
        rgb=mix(vec3(.83,.96,1.),rgb,min(border.x,border.y));
      }
      pixel=vec4(rgb,1.);
    }`;
  const program=gl.createProgram();
  for(const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]) {
    const shader=gl.createShader(type);
    gl.shaderSource(shader,source);
    gl.compileShader(shader);
    gl.attachShader(program,shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program,gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  const points=[],indices=[],n=120,stride=n+1;
  function quad(a,b,c,d){indices.push(a,b,c,a,c,d);}
  for(let j=0;j<=n;j++)for(let i=0;i<=n;i++) {
    const k=points.length/3;
    points.push(i/n,j/n,0);
    if(i&&j)quad(k-stride-1,k-stride,k,k-1);
  }
  // Join the surface to a thin edge around the plate.
  for(const [first,step] of [[0,1],[n*stride,1],[0,stride],[n,stride]]) {
    for(let i=0;i<=n;i++) {
      const a=first+i*step,b=points.length/3;
      points.push(points[3*a],points[3*a+1],1);
      if(i)quad(a-step,a,b,b-1);
    }
  }
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(points),gl.STATIC_DRAW);
  const attribute=gl.getAttribLocation(program,'point');
  gl.enableVertexAttribArray(attribute);
  gl.vertexAttribPointer(attribute,3,gl.FLOAT,false,0,0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices),gl.STATIC_DRAW);
  gl.enable(gl.DEPTH_TEST);
  const uniform=name=>gl.getUniformLocation(program,name);
  const basis=uniform('basis'),origin=uniform('origin'),sources=uniform('source[0]'),azimuth=uniform('azimuth');
  gl.uniform3fv(uniform('ramp[0]'),spectrum.flat().map(c=>c/255));
  gl.uniform1f(uniform('density'),canvas.width/650);
  return (pulses,view)=>{
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.uniform4fv(sources,pulses.flat());
    gl.uniform4f(basis,view.xu,view.yu,view.xv,view.yv);
    gl.uniform3f(origin,...view.project(.5,.5),177*view.zScale);
    gl.uniform2f(azimuth,Math.sin(view.yaw+.65),Math.cos(view.yaw+.65));
    gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0);
  };
}
