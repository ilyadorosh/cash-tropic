/* ============================================================================
   COSMOSVIEW: what you see and hear. WebGL 2, Web Audio, no libraries.
     const game = CosmosView.mount(element, {seed, config, storage, onEvent, sound, maxDpr, keys})
   The sheet is Flamm's paraboloid, z = √(8μ)·(√r − μ/2√r), drawn twice as deep as it is, with the finger's halo as a cone.
   Its triangles are the flat version of the planet's dome. Colour carries physics: blackbody glow, redshift,
   the red of hydrogen, the band where water stays liquid.
   ========================================================================== */
import { Cosmos } from "./sim";

export const CosmosView = (() => {
  "use strict";
  const {
      hypot,
      sqrt,
      cbrt,
      min,
      max,
      abs,
      cos,
      sin,
      atan2,
      exp,
      log,
      log2,
      floor,
      round,
      PI,
    } = Math,
    TAU = PI * 2;
  const cl = (v, a, b) => max(a, min(b, v)),
    mix = (a, b, t) => a + (b - a) * t,
    ss = (a, b, v) => {
      const t = cl((v - a) / (b - a), 0, 1);
      return t * t * (3 - 2 * t);
    },
    ease = (k, dt) => 1 - exp(-k * dt);

  /* ---- colour of heat (kelvin → light), shared by shaders and lines ---- */
  function heat(T) {
    const t = T / 100;
    let r, g, b;
    if (t <= 66) {
      r = 1;
      g = cl(0.39008 * log(max(t, 1)) - 0.63184, 0, 1);
      b = t <= 19 ? 0 : cl(0.54321 * log(t - 10) - 1.19625, 0, 1);
    } else {
      r = cl(1.29294 * (t - 60) ** -0.1332, 0, 1);
      g = cl(1.12989 * (t - 60) ** -0.07551, 0, 1);
      b = 1;
    }
    const l = ss(620, 1500, T) * min(1.7, 0.35 + (T / 3600) ** 1.3);
    return [r * l, g * l, b * l];
  }

  /* ---- shaders ---- */
  const NB = 14;
  const SPACE = `
uniform mat4 uM;uniform vec4 uW[${NB}];uniform int uNW;uniform vec4 uD[4];uniform int uND;uniform vec4 uR[6];uniform int uNR;uniform vec4 uG;uniform float uGk;uniform vec3 uL; // uL: bubble, reach, how much too deep it is drawn
vec2 sheet(vec2 p){float z=0.,U=0.,L=sqrt(uL.x);
 for(int i=0;i<uNW;i++){vec4 w=uW[i];float r=distance(p,w.xy);if(r>uL.x)continue;if(r<w.w)r=.5*(w.w+r*r/w.w);r=max(r,1.5);float s=sqrt(r);z+=sqrt(8.*w.z)*((L-s)*(L-s)/(2.*L)+w.z*.5*(1./s-1./L));U+=w.z*(1./r-1./uL.x);}
 for(int i=0;i<uND;i++){vec4 w=uD[i];float x=sqrt(dot(p-w.xy,p-w.xy)+w.w*w.w),D=sqrt(uL.y*uL.y+w.w*w.w);if(x<D){z+=w.z*(D-x)*(D-x)/(2.*D);U+=.5*w.z*w.z*log(D/x);}}
 for(int i=0;i<uNR;i++){vec4 w=uR[i];float r=distance(p,w.xy),d=(r-w.z)/(30.+w.z*.10);z+=w.w*sin(d*2.4)*exp(-d*d);}
 if(uG.z>0.){vec2 d=p-uG.xy;float r=max(length(d),30.);z+=uG.z*cos(2.*atan(d.y,d.x)-uG.w-uGk*r)*smoothstep(1400.,200.,r);}
 return vec2(z*uL.z,U);}
float clock(float U){U=min(U,1.99);return (2.-U)/(2.+U);}
vec3 shift(float U){float t=1.-clock(U);vec3 c=mix(vec3(.50,.66,.86),vec3(1.,.66,.38),smoothstep(.02,.13,t));return mix(c,vec3(.92,.16,.10),smoothstep(.12,.42,t));}`;
  const BB = `vec3 bb(float T){float t=T/100.;vec3 c;if(t<=66.)c=vec3(1.,.39008*log(max(t,1.))-.63184,t<=19.?0.:.54321*log(t-10.)-1.19625);else c=vec3(1.29294*pow(t-60.,-.1332),1.12989*pow(t-60.,-.07551),1.);return clamp(c,0.,1.)*smoothstep(620.,1500.,T)*min(1.7,.35+pow(T/3600.,1.3));}`;
  const HEAD = "#version 300 es\nprecision highp float;precision highp int;\n";
  const SH = {
    // the wireframe of space: three families of lines, the same triangles as the dome
    sheet: [
      SPACE +
        `in vec2 aQ;uniform vec4 uBox;out vec2 vP;out float vU;void main(){vec2 p=uBox.xy+aQ*uBox.zw,s=sheet(p);vP=p;vU=s.y;gl_Position=uM*vec4(p,-s.x,1.);}`,
      SPACE +
        `in vec2 vP;in float vU;out vec4 o;uniform float uE,uA,uPx;uniform vec2 uC;uniform vec4 uHZ[4];uniform float uFar;
 float fam(float x){float f=fwidth(x),d=abs(fract(x-.5)-.5),l=1.-smoothstep(.25,1.,d/(f*uPx));return l*(1.-smoothstep(.22,.55,f*uPx));}
 float lat(vec2 p,float h){return max(fam(p.y/h),max(fam((p.x*.8660254+p.y*.5)/h),fam((p.x*.8660254-p.y*.5)/h)));}
 void main(){for(int i=0;i<uNW;i++)if(uW[i].w<uW[i].z&&distance(vP,uW[i].xy)<5.*uW[i].z)discard; // nothing comes back from inside the shadow
  float a=clock(vU),t=1.-a,l=lat(vP,uE)*.30+lat(vP,uE*4.)*.30+lat(vP,uE*.5)*.42*smoothstep(.028,.15,t);vec3 c=shift(vU)*l*(1.+1.5*smoothstep(.03,.34,t))*uA;
  for(int i=0;i<4;i++){vec4 h=uHZ[i];if(h.w>0.){float q=distance(vP,h.xy)/h.z;c+=vec3(.10,.42,.40)*smoothstep(.80,.93,q)*smoothstep(1.22,1.07,q)*(.05+.35*l)*h.w;}}
  float d=distance(vP,uC)/uFar;c*=smoothstep(1.,.45,d);o=vec4(c,0.);}`,
    ],
    // any luminous line: two ends on the sheet, h above it (h is time when you tilt the view)
    line: [
      SPACE +
        `in vec2 aC;in vec3 aA;in vec3 aB;in vec4 aK;in vec2 aW;uniform vec2 uRes;out vec4 vK;out vec2 vS;
 vec4 at(vec3 p){return uM*vec4(p.xy,aW.x<0.?p.z:p.z-sheet(p.xy).x,1.);}
 void main(){vec4 a=at(aA),b=at(aB);vec2 s=a.xy/a.w*uRes,e=b.xy/b.w*uRes,d=e-s;float l=length(d);d=l>1e-3?d/l:vec2(1.,0.);float w=abs(aW.x),W=max(w,.75)+1.;vec2 n=vec2(-d.y,d.x);vec4 p=aC.x<.5?a:b;p.xy+=n*aC.y*W/uRes*p.w;gl_Position=p;vK=vec4(aK.rgb,mix(aK.a,aW.y,aC.x))*min(1.,w/.75);vS=vec2(aC.y*W,max(w,.75));}`,
      `in vec4 vK;in vec2 vS;out vec4 o;void main(){float a=1.-smoothstep(vS.y-.8,vS.y+.8,abs(vS.x));o=vec4(vK.rgb*vK.a*a,0.);}`,
    ],
    // dust, hydrogen, spray, light: each grain is drawn as the path it just took
    dust: [
      SPACE +
        BB +
        `in vec2 aC;in vec4 aP;in vec4 aG;uniform vec2 uRes,uV;uniform float uT,uCc,uCe,uPx,uTv;out vec3 vK;out vec2 vS;
 void main(){float k=aG.y;vec2 v=aP.zw-uV,q=aP.xy-(k>2.5&&k<3.5?normalize(aP.zw)*(34.+90.*min(1.,aG.w)):v*uT);vec4 a=uM*vec4(aP.xy,-sheet(aP.xy).x,1.),b=uM*vec4(q,-sheet(q).x-(k>2.5&&k<3.5?0.:uTv),1.);
  vec2 s=a.xy/a.w*uRes,e=b.xy/b.w*uRes,d=e-s;float l=length(d);d=l>1e-3?d/l:vec2(1.,0.);float W=(k>.5&&k<1.5?.85:k>3.5?.7:k>2.5?.8:.55)*uPx;vec2 n=vec2(-d.y,d.x);vec4 p=aC.x<.5?a:b;p.xy+=n*aC.y*(W+1.)/uRes*p.w;gl_Position=p;
  float dop=1.+aP.w*uCe/uCc,T=aG.x*1000.*dop;vec3 c=k<.5?vec3(.62,.70,.76)*.42:k<1.5?vec3(.95,.34,.42)*.62:k<2.5?vec3(0.):k<3.5?bb(T)*.7+vec3(.1):vec3(.45,.85,.95)*.34;c+=bb(T)*dop*dop*dop*(k>2.5?0.:.95);
  for(int i=0;i<uNW;i++)if(uW[i].w<uW[i].z&&distance(aP.xy,uW[i].xy)<4.6*uW[i].z)c*=0.;vK=c*aG.z*(1.-.92*aC.x);vS=vec2(aC.y*(W+1.),W);}`,
      `in vec3 vK;in vec2 vS;out vec4 o;void main(){float a=1.-smoothstep(vS.y-.7,vS.y+.7,abs(vS.x));o=vec4(vK*a,0.);}`,
    ],
    // planets: a geodesic dome of glass, 180 triangles, each of its 720 cells with its own temperature and life
    dome: [
      `uniform mat4 uM;in vec3 aP;in vec3 aN;in vec3 aB;in vec3 aF;in vec3 aF2;in float aI;uniform float uLat;uniform vec3 uC;uniform float uRad;uniform vec4 uQ;uniform vec3 uS;uniform vec2 uO;uniform vec3 uSc;uniform sampler2D uTx;uniform float uT0;out vec3 vN,vB,vF,vW;out float vT,vLat;flat out float vL;
 vec3 turn(vec3 v){v=vec3(v.x*uQ.x-v.y*uQ.y,v.x*uQ.y+v.y*uQ.x,v.z);return vec3(v.x,v.y*uQ.z-v.z*uQ.w,v.y*uQ.w+v.z*uQ.z);}
 void main(){vec3 n=turn(aP),m=turn(aN);float c=n.x*uO.x+n.y*uO.y,q=1.+uS.x*n.x*n.x+2.*uS.y*n.x*n.y+uS.z*n.y*n.y-(uS.x+uS.z)*n.z*n.z;vec2 p3=uO;float A=length(p3);if(A>1e-4){c/=A;q+=A*.5*(5.*c*c*c-3.*c);}
  vec4 t=uT0>0.?vec4(uT0,0.,0.,0.):texelFetch(uTx,ivec2(int(aI),0),0);vT=t.r;vL=t.g;vN=m;vB=aB;vF=mix(aF,aF2,uLat);vLat=aP.z;vW=n;gl_Position=uM*vec4(uC+turn(aP*uSc)*uRad*max(q,.25),1.);}`,
      BB +
        `in vec3 vN,vB,vF,vW;in float vT,vLat;flat in float vL;out vec4 o;uniform vec3 uSun,uSunC,uHue;uniform float uBack,uEdge,uGas,uFade,uClk,uTime,uLand;uniform vec3 uEye;
 void main(){float day=max(0.,dot(normalize(vN),uSun)),term=smoothstep(-.12,.22,dot(normalize(vW),uSun));vec3 f=max(fwidth(vB),vec3(1e-5)),e3=vF*(1.-smoothstep(vec3(0.),f*uEdge,vB));float e=max(e3.x,max(e3.y,e3.z));
  float rim=pow(1.-abs(dot(normalize(vW),uEye)),2.5);vec3 sea=vec3(.022,.095,.165),land=vec3(.25,.33,.29);vec3 g=mix(sea,land,uLand>0.?step(.5,fract(vL*.5)*2.):.6)*uHue;
  float life=uLand>0.?floor(vL*.5)/120.:0.;life=min(1.,life);
  float band=.5+.5*sin(vLat*17.+.8*sin(vLat*41.));vec3 gas=mix(vec3(.30,.24,.18),vec3(.55,.47,.38),band)*uHue;g=mix(g,gas*.8,uGas);
  vec3 c=g*(.22+1.5*day*uSunC);c+=vec3(.10,.55,.26)*life*.36*day*uSunC;c+=vec3(1.,.80,.46)*life*(1.-term)*(.35+.65*step(.42,fract(sin(dot(floor(vN*31.),vec3(12.98,78.23,37.7)))*43758.5)))*.85;
  vec3 hot=bb(vT);float hl=dot(hot,vec3(.33));vec3 line=mix(vec3(.50,.68,.84),vec3(.80,.90,1.),term)*(.20+.42*term)*(1.-.62*uGas);
  if(uBack>.5){o=vec4((line*e*.20+hot*.16*(1.-e))*uFade,0.);return;}
  c+=hot*(1.-.35*e);c+=line*e*(1.-min(1.,hl*.8));c+=mix(vec3(.30,.55,.80),hot,min(1.,hl))*rim*(.18+.5*term);c*=mix(vec3(1.,.35,.25)*.6,vec3(1.),uClk);o=vec4(c*uFade,.93*uFade);}`,
    ],
    // stars: limb darkening, granules, a corona falling as 1/r²
    star: [
      `uniform mat4 uM;uniform vec3 uC;uniform vec2 uK;uniform float uRad;in vec2 aC;out vec2 v;void main(){v=aC*5.;vec4 p=uM*vec4(uC,1.);p.xy+=v*uRad*uK;gl_Position=p;}`,
      BB +
        `in vec2 v;out vec4 o;uniform float uTime,uTemp,uSeed,uFuel,uKick;uniform vec2 uS2;
 vec3 h3(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
 vec2 cell(vec3 p){vec3 b=floor(p),f=p-b;float d1=9.,d2=9.;for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){vec3 g=vec3(x,y,z),r=g+.5+.42*sin(uTime*1.3+6.28*h3(b+g))-f;float d=dot(r,r);if(d<d1){d2=d1;d1=d;}else if(d<d2)d2=d;}return sqrt(vec2(d1,d2));}
 void main(){float r=length(v);vec3 c=bb(uTemp);float lum=max(c.r,max(c.g,c.b));vec3 tint=pow(c/max(lum,.01),vec3(1.7));vec3 a=vec3(0.);float al=0.;
  if(r<1.){float mu=sqrt(1.-r*r);vec3 n=vec3(v,mu);float q=uTime*.12+uSeed;n.xz=mat2(cos(q),-sin(q),sin(q),cos(q))*n.xz;vec2 w=cell(n*9.+uSeed);float g=smoothstep(.0,.26,w.y-w.x),big=.5+.5*sin(n.x*3.1+uTime*.21+2.*sin(n.y*2.3-uTime*.13));float limb=1.-.6*(1.-mu);a=mix(tint*tint,mix(tint,vec3(1.),.62),.35+.45*g+.20*big)*limb*(1.12+.3*uKick)*min(1.3,.62+lum*.5);al=smoothstep(1.,.985,r);a*=al;}
  float h=max(r,1.);float cor=(1./(h*h)-.04)*smoothstep(5.,2.,r);float ray=.82+.18*sin(atan(v.y,v.x)*9.+uTime*.4+uSeed*3.);a+=tint*cor*(r<1.?.06:.50)*ray*(.85+uKick);o=vec4(max(a,0.),al);}`,
    ],
    // black holes: the shadow is 2.6 Schwarzschild radii wide, its rim is light that went round
    hole: [
      `uniform mat4 uM;uniform vec3 uC;uniform vec2 uK;uniform float uRad;in vec2 aC;out vec2 v;void main(){v=aC*2.4;vec4 p=uM*vec4(uC,1.);p.xy+=v*uRad*uK;gl_Position=p;}`,
      `in vec2 v;out vec4 o;uniform float uTime,uGlow,uPxr;void main(){float r=length(v),w=max(.018,1.2*uPxr);float s=1.-smoothstep(1.-w,1.+w*.4,r);float beam=1.+.55*v.x/max(r,.01);float ring=exp(-pow((r-1.015)/w,2.))*1.25+exp(-pow((r-1.075)/(w*.7),2.))*.35;float halo=.10*exp(-(r-1.)*3.2)*step(1.,r);vec3 c=mix(vec3(1.,.70,.42),vec3(1.,.93,.84),.5+.5*v.x/max(r,.01))*(ring*(.55+.45*uGlow)+halo*uGlow)*beam;o=vec4(c*smoothstep(2.4,1.7,r),s*.985);}`,
    ],
    // soft light
    glow: [
      `uniform mat4 uM;uniform vec2 uK;in vec2 aC;in vec4 aA;in vec4 aK;out vec2 v;out vec4 k;void main(){v=aC;k=aK;vec4 p=uM*vec4(aA.xyz,1.);p.xy+=aC*aA.w*uK;gl_Position=p;}`,
      `in vec2 v;in vec4 k;out vec4 o;void main(){float r=dot(v,v);float a=max(0.,1./(1.+k.a*r)-1./(1.+k.a))*step(r,1.);o=vec4(k.rgb*a,0.);}`,
    ],
    // the far sky, bent around holes
    sky: [
      `uniform vec4 uV;uniform vec3 uH[3];uniform float uPx;in vec4 aS;out vec3 k;void main(){vec2 p=fract(aS.xy-uV.xy*aS.z)*2.-1.;p*=1.1;for(int i=0;i<3;i++){if(uH[i].z<=0.)continue;vec2 d=(p-uH[i].xy)*vec2(uV.z/uV.w,1.);float r=max(length(d),1e-4),e=uH[i].z;p+=d/r*(.5*(r+sqrt(r*r+4.*e*e))-r)*vec2(uV.w/uV.z,1.);}gl_Position=vec4(p,0.,1.);gl_PointSize=uPx*(.8+1.6*aS.w*aS.w*aS.w);k=mix(vec3(1.,.82,.66),vec3(.74,.85,1.),fract(aS.w*7.3))*(.10+.5*aS.w*aS.w);}`,
      `in vec3 k;out vec4 o;void main(){vec2 d=gl_PointCoord-.5;o=vec4(k*smoothstep(.5,.15,length(d)),0.);}`,
    ],
  };
  function program(gl, name) {
    const [v, f] = SH[name],
      mk = (t, s) => {
        const o = gl.createShader(t);
        gl.shaderSource(o, HEAD + s);
        gl.compileShader(o);
        if (!gl.getShaderParameter(o, gl.COMPILE_STATUS))
          throw Error(name + ": " + gl.getShaderInfoLog(o));
        return o;
      };
    const p = gl.createProgram();
    gl.attachShader(p, mk(gl.VERTEX_SHADER, v));
    gl.attachShader(p, mk(gl.FRAGMENT_SHADER, f));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS))
      throw Error(name + ": " + gl.getProgramInfoLog(p));
    const u = {},
      a = {};
    for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i--; ) {
      const n = gl.getActiveUniform(p, i).name.replace("[0]", "");
      u[n] = gl.getUniformLocation(p, n);
    }
    for (let i = gl.getProgramParameter(p, gl.ACTIVE_ATTRIBUTES); i--; ) {
      const n = gl.getActiveAttrib(p, i).name;
      a[n] = gl.getAttribLocation(p, n);
    }
    return { p, u, a };
  }

  /* ---- a geodesic sphere with n subdivisions per edge ---- */
  function dome(n) {
    const P = [
        [0, 0, 1],
        [0, 0, -1],
      ],
      la = Math.atan(0.5),
      F = [],
      o = [];
    for (let k = 0; k < 5; k++)
      P.push([
        cos(la) * cos((k * TAU) / 5),
        cos(la) * sin((k * TAU) / 5),
        sin(la),
      ]);
    for (let k = 0; k < 5; k++)
      P.push([
        cos(la) * cos(((k + 0.5) * TAU) / 5),
        cos(la) * sin(((k + 0.5) * TAU) / 5),
        -sin(la),
      ]);
    for (let k = 0; k < 5; k++) {
      const a = 2 + k,
        b = 2 + ((k + 1) % 5),
        c = 7 + k,
        d = 7 + ((k + 1) % 5);
      F.push([0, a, b], [a, c, b], [c, d, b], [1, d, c]);
    }
    for (const f of F) {
      const [A, B, C] = f.map((i) => P[i]),
        at = (i, j) => {
          const v = [0, 1, 2].map(
              (k) => A[k] + ((B[k] - A[k]) * i) / n + ((C[k] - A[k]) * j) / n,
            ),
            l = hypot(...v);
          return v.map((x) => x / l);
        },
        add = (...q) => {
          const V = q.map((p) => at(...p)),
            m = [0, 1, 2].map((k) => V[0][k] + V[1][k] + V[2][k]),
            l = hypot(...m);
          V.forEach((v, i) =>
            o.push(
              ...v,
              ...m.map((x) => x / l),
              +(i === 0),
              +(i === 1),
              +(i === 2),
              1,
              1,
              1,
              0,
              1,
              1,
              1,
            ),
          );
        };
      for (let i = 0; i < n; i++)
        for (let j = 0; j < n - i; j++) {
          add([i, j], [i + 1, j], [i, j + 1]);
          if (i + j < n - 1) add([i + 1, j], [i + 1, j + 1], [i, j + 1]);
        }
    }
    return o;
  }
  function domeOf(G) {
    const o = [];
    for (let f = 0; f < G.N; f++)
      for (let k = 0; k < 3; k++)
        o.push(
          G.tri[f * 9 + k * 3],
          G.tri[f * 9 + k * 3 + 1],
          G.tri[f * 9 + k * 3 + 2],
          G.mid[f * 3],
          G.mid[f * 3 + 1],
          G.mid[f * 3 + 2],
          +(k === 0),
          +(k === 1),
          +(k === 2),
          G.flag[f * 3],
          G.flag[f * 3 + 1],
          G.flag[f * 3 + 2],
          f,
          G.flag2[f * 3],
          G.flag2[f * 3 + 1],
          G.flag2[f * 3 + 2],
        );
    return o;
  }

  /* ---- an n-dimensional cube, turned in every plane at once and dropped into three ---- */
  function ncube(n) {
    const E = [];
    for (let a = 0; a < 1 << n; a++)
      for (let d = 0; d < n; d++)
        if (!((a >> d) & 1)) E.push([a, a | (1 << d)]);
    return { n, E };
  }
  function turnCube(C, t) {
    const n = C.n,
      V = [];
    for (let a = 0; a < 1 << n; a++) {
      const v = [];
      for (let d = 0; d < n; d++) v.push(((a >> d) & 1) * 2 - 1);
      let q = 0;
      for (let i = 0; i < n; i++)
        for (let j = i + 1; j < n; j++) {
          if ((i + j) % 2 && j - i > 1 && n > 5) continue;
          const w = t * (0.21 + 0.13 * ((q * 7) % 5)) * (q % 2 ? 1 : -1);
          q++;
          const c = cos(w),
            s = sin(w),
            x = v[i],
            y = v[j];
          v[i] = c * x - s * y;
          v[j] = s * x + c * y;
        }
      let p = v;
      for (let m = n; m > 3; m--) {
        const k = 1 / (2.15 * sqrt(m) * 0.62 - p[m - 1] * 0.62);
        p = p.slice(0, m - 1).map((x) => x * k * 1.25);
      }
      V.push(p);
    }
    const R = max(...V.map((p) => hypot(...p)));
    return V.map((p) => p.map((x) => x / R));
  }

  /* ============================================================================
   Sound. Orbits are strings: a string is tuned by its orbital period (Kepler), and crossing it plucks it.
   A struck world rings with the measured modes of the Earth, 0S2 to 0S6, moved up into hearing range.
   ========================================================================== */
  function sound(on = true) {
    let ac = null,
      out,
      wet,
      vol = on ? 1 : 0,
      voice = null,
      chirp = null,
      pad = null;
    const cache = new Map(),
      ROOT = 146.83,
      SCALE = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3];
    const snap = (f) => {
      let o = 0;
      while (f >= ROOT * 2) {
        f /= 2;
        o++;
      }
      while (f < ROOT) {
        f *= 2;
        o--;
      }
      let b = SCALE[0],
        d = 9;
      for (const s of [...SCALE, 2]) {
        const e = abs(log2(f / ROOT / s));
        if (e < d) {
          d = e;
          b = s;
        }
      }
      return ROOT * b * 2 ** o;
    };
    function wake() {
      if (ac) {
        if (ac.state === "suspended") ac.resume();
        return;
      }
      const A = window.AudioContext || window.webkitAudioContext;
      if (!A) return;
      ac = new A();
      build(ac);
      ac.resume && ac.resume();
    }
    function build(c) {
      ac = c;
      out = c.createGain();
      out.gain.value = vol * 0.85;
      const lim = c.createDynamicsCompressor();
      lim.threshold.value = -16;
      lim.ratio.value = 5;
      lim.attack.value = 0.004;
      lim.release.value = 0.22;
      const hp = c.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.value = 32;
      out.connect(hp).connect(lim).connect(c.destination);
      const n = (c.sampleRate * 3) | 0,
        ir = c.createBuffer(2, n, c.sampleRate);
      for (let k = 0; k < 2; k++) {
        const d = ir.getChannelData(k);
        let l = 0;
        for (let i = 0; i < n; i++) {
          const t = i / n;
          l += (Math.random() * 2 - 1 - l) * (0.55 - 0.42 * t);
          d[i] = l * (1 - t) ** 2.6;
        }
      }
      const v = c.createConvolver();
      v.buffer = ir;
      wet = c.createGain();
      wet.gain.value = 0.55;
      wet.connect(v).connect(out);
    }
    const at = (pan, a) => {
      const g = ac.createGain(),
        p = ac.createStereoPanner ? ac.createStereoPanner() : null;
      g.gain.value = a;
      if (p) {
        p.pan.value = cl(pan, -0.8, 0.8);
        g.connect(p);
        p.connect(out);
        p.connect(wet);
      } else {
        g.connect(out);
        g.connect(wet);
      }
      return g;
    };
    function string(f) {
      // Karplus and Strong, 1983: a delay line that forgets its high notes
      const k = round(f * 4);
      if (cache.has(k)) return cache.get(k);
      const sr = ac.sampleRate,
        N = floor(sr / f),
        fr = sr / f - N - 0.5,
        n = floor(sr * min(3.4, 1.5 + 260 / f)),
        b = ac.createBuffer(1, n, sr),
        d = b.getChannelData(0),
        L = new Float32Array(N + 1);
      let s = 0;
      for (let r = 0; r < 3; r++)
        for (let i = 0; i < N; i++) {
          s +=
            ((r ? L[i] : Math.random() * 2 - 1) - s) *
            (0.32 + 0.12 * (f < 150));
          L[i] = s;
        }
      let m = 0,
        av = 0;
      for (let i = 0; i < N; i++) av += L[i] / N;
      for (let i = 0; i < N; i++) {
        L[i] -= av;
        m = max(m, abs(L[i]));
      }
      for (let i = 0; i < N; i++) L[i] /= m || 1;
      let p = 0,
        z = 0;
      const g = 0.9992 - 0.00035 * (f / 300),
        q = cl(0.5 + fr * 0.35, 0.15, 0.85);
      for (let i = 0; i < n; i++) {
        const x = L[p],
          e = i / n;
        d[i] = x * min(1, i / 90) * (1 - e) ** 1.4;
        const y = (x * (1 - q) + z * q) * g;
        z = x;
        L[p] = y;
        p = (p + 1) % N;
      }
      cache.set(k, b);
      if (cache.size > 40) cache.delete(cache.keys().next().value);
      return b;
    }
    return {
      snap,
      ROOT,
      wake,
      build,
      get ac() {
        return ac;
      },
      get on() {
        return vol > 0;
      },
      set on(v) {
        vol = v ? 1 : 0;
        if (ac) out.gain.setTargetAtTime(vol * 0.85, ac.currentTime, 0.06);
      },
      pluck(f, a = 0.5, pan = 0) {
        if (!ac || !vol) return;
        f = snap(f);
        while (f < 82) f *= 2;
        const s = ac.createBufferSource(),
          lp = ac.createBiquadFilter();
        s.buffer = string(f);
        lp.type = "lowpass";
        lp.frequency.value = 700 + a * 4200;
        s.connect(lp).connect(at(pan, min(0.42, 0.1 + a * 0.34)));
        s.start();
      },
      tick(f, a, pan) {
        if (!ac || !vol) return;
        const t = ac.currentTime,
          o = ac.createOscillator(),
          g = at(pan, 0);
        o.frequency.value = snap(f);
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(a, t + 0.006);
        g.gain.exponentialRampToValueAtTime(1e-4, t + 0.22);
        o.connect(g);
        o.start(t);
        o.stop(t + 0.25);
      },
      ring(f, a, hot = 0, pan = 0) {
        // the planet as a bell
        if (!ac || !vol) return;
        f = snap(f);
        const t = ac.currentTime,
          g = at(pan, min(0.5, a));
        [1, 1.515, 2.092, 2.716, 3.35].forEach((r, i) => {
          const o = ac.createOscillator(),
            e = ac.createGain(),
            l = (2.9 - 0.42 * i) * (0.6 + a);
          o.frequency.value = f * r;
          e.gain.setValueAtTime(0, t);
          e.gain.linearRampToValueAtTime(
            [0.5, 0.34, 0.24, 0.15, 0.1][i],
            t + 0.004 + 0.004 * i,
          );
          e.gain.exponentialRampToValueAtTime(1e-4, t + l);
          o.connect(e).connect(g);
          o.start(t);
          o.stop(t + l + 0.05);
        });
        const n = ac.createBufferSource(),
          b = ac.createBuffer(1, (ac.sampleRate * 0.4) | 0, ac.sampleRate),
          d = b.getChannelData(0);
        for (let i = 0; i < d.length; i++)
          d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 5;
        n.buffer = b;
        const lp = ac.createBiquadFilter();
        lp.type = "lowpass";
        lp.frequency.setValueAtTime(260 + hot * 2600, t);
        lp.frequency.exponentialRampToValueAtTime(90, t + 0.35);
        const ng = ac.createGain();
        ng.gain.value = 0.9 + hot * 0.5;
        n.connect(lp).connect(ng).connect(g);
        n.start(t);
      },
      swell(f, a, len = 2.6, up = 1) {
        if (!ac || !vol) return;
        const t = ac.currentTime,
          g = at(0, 0);
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(a, t + len * 0.35);
        g.gain.exponentialRampToValueAtTime(1e-4, t + len);
        for (const r of [1, 1.5, 2, 2.5]) {
          const o = ac.createOscillator();
          o.type = r > 1.6 ? "sine" : "triangle";
          o.frequency.setValueAtTime(f * r, t);
          o.frequency.exponentialRampToValueAtTime(f * r * up, t + len);
          const e = ac.createGain();
          e.gain.value = 0.34 / r;
          o.connect(e).connect(g);
          o.start(t);
          o.stop(t + len + 0.05);
        }
      },
      voice(f, a) {
        // your own orbit, gliding: a theremin tuned by angular speed
        if (!ac) return;
        const t = ac.currentTime;
        if (!voice) {
          if (a <= 0) return;
          const o = ac.createOscillator(),
            p = ac.createOscillator(),
            lp = ac.createBiquadFilter(),
            g = ac.createGain(),
            h = ac.createGain();
          o.type = "triangle";
          p.type = "sine";
          lp.type = "lowpass";
          lp.frequency.value = 900;
          h.gain.value = 0.5;
          g.gain.value = 0;
          o.connect(lp);
          p.connect(h).connect(lp);
          lp.connect(g);
          g.connect(out);
          g.connect(wet);
          o.start();
          p.start();
          voice = { o, p, g, lp };
        }
        voice.o.frequency.setTargetAtTime(f, t, 0.05);
        voice.p.frequency.setTargetAtTime(f * 2, t, 0.05);
        voice.lp.frequency.setTargetAtTime(500 + f * 2.2, t, 0.1);
        voice.g.gain.setTargetAtTime(vol ? a : 0, t, a > 0 ? 0.09 : 0.28);
      },
      wave(f, a) {
        if (!ac) return;
        const t = ac.currentTime;
        if (!chirp) {
          if (a <= 0) return;
          const o = ac.createOscillator(),
            g = ac.createGain();
          o.type = "sine";
          g.gain.value = 0;
          o.connect(g);
          g.connect(out);
          g.connect(wet);
          o.start();
          chirp = { o, g };
        }
        chirp.o.frequency.setTargetAtTime(cl(f, 30, 900), t, 0.03);
        chirp.g.gain.setTargetAtTime(vol ? a : 0, t, 0.06);
      },
      warmth(a, f) {
        if (!ac) return;
        const t = ac.currentTime;
        if (!pad) {
          if (a <= 0) return;
          const g = ac.createGain(),
            lp = ac.createBiquadFilter();
          g.gain.value = 0;
          lp.type = "lowpass";
          lp.frequency.value = 420;
          const O = [1, 1.5, 2.003].map((r, i) => {
            const o = ac.createOscillator();
            o.type = i ? "sine" : "triangle";
            o.connect(lp);
            o.start();
            return [o, r];
          });
          lp.connect(g);
          g.connect(out);
          g.connect(wet);
          pad = { g, O };
        }
        for (const [o, r] of pad.O) o.frequency.setTargetAtTime(f * r, t, 0.8);
        pad.g.gain.setTargetAtTime(vol ? a : 0, t, 0.9);
      },
      hush() {
        this.voice(200, 0);
        this.wave(60, 0);
        this.warmth(0, 73);
      },
      end() {
        if (ac && ac.close) ac.close();
        ac = null;
      },
    };
  }

  /* ---- the page around the canvas ---- */
  const CSS = `.cz{position:absolute;inset:0;overflow:hidden;background:#040b14;color:#dbe7f1;font:14px/1.35 B612,system-ui,sans-serif;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent}
.cz canvas{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;cursor:crosshair;outline:none}
.cz-read{position:absolute;top:calc(14px + env(safe-area-inset-top));left:calc(16px + env(safe-area-inset-left));display:flex;gap:18px;pointer-events:none;font-variant-numeric:tabular-nums}
.cz-read div{display:grid}.cz-read span{font-size:13px;color:#8ea6ba}.cz-read b{font-weight:400;font-size:19px;letter-spacing:.01em}
.cz-bar{position:absolute;right:calc(10px + env(safe-area-inset-right));top:calc(8px + env(safe-area-inset-top));display:flex;gap:2px}
.cz button{font:inherit;color:inherit;background:none;border:0;cursor:pointer}
.cz-bar button{width:44px;height:44px;display:grid;place-items:center;border-radius:50%;color:#b6cadb}.cz-bar button:hover{color:#fff;background:#9cc4e61c}.cz-bar button[data-b=time][aria-pressed=true]{color:#fff;background:#9cc4e630}.cz button:focus-visible,.cz input:focus-visible{outline:2px solid #9fd0ff;outline-offset:2px}
.cz-bar svg{width:24px;height:24px;fill:none;stroke:currentColor;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round}
.cz-say{position:absolute;left:0;right:0;bottom:calc(26px + env(safe-area-inset-bottom));margin:0 auto;padding:0 24px;max-width:34rem;text-align:center;font-size:17px;pointer-events:none;opacity:0;transition:opacity .5s;text-shadow:0 0 12px #040b14,0 0 4px #040b14;text-wrap:balance}.cz-say.on{opacity:1}
.cz-panel{position:absolute;right:0;top:0;bottom:0;width:min(330px,100%);padding:calc(14px + env(safe-area-inset-top)) 20px calc(20px + env(safe-area-inset-bottom));background:#071524;border-left:1px solid #9cc4e62b;overflow-y:auto;overscroll-behavior:contain;touch-action:pan-y}
.cz-panel[hidden]{display:none}.cz-panel header{display:flex;align-items:center;justify-content:space-between;margin-bottom:6px}.cz-panel h2{font-size:19px;font-weight:400;margin:0}
.cz-panel label{display:grid;grid-template-columns:1fr auto;gap:0 10px;padding:5px 0;font-size:15px}.cz-panel output{color:#8ea6ba;font-variant-numeric:tabular-nums}
.cz-panel input{grid-column:1/-1;width:100%;height:30px;margin:0;appearance:none;-webkit-appearance:none;background:none;cursor:pointer}
.cz-panel input::-webkit-slider-runnable-track{height:2px;background:#5d7d98}.cz-panel input::-moz-range-track{height:2px;background:#5d7d98}
.cz-panel input::-webkit-slider-thumb{-webkit-appearance:none;width:20px;height:20px;margin-top:-9px;border-radius:50%;background:#dbe7f1;border:0}.cz-panel input::-moz-range-thumb{width:20px;height:20px;border-radius:50%;background:#dbe7f1;border:0}
.cz-act{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:12px}.cz-act button{min-height:44px;border:1px solid #9cc4e655;border-radius:6px;padding:8px 10px}.cz-act button:hover{background:#9cc4e61f}.cz-close{width:44px;height:44px;margin-right:-10px;font-size:24px!important;line-height:1}
.cz-off{position:absolute;inset:0;display:grid;place-items:center;padding:24px;text-align:center;font-size:17px}
.cz{container-type:inline-size}@container(max-width:420px){.cz-read{gap:13px}.cz-read b{font-size:17px}}@container(max-width:350px){.cz-read div:nth-child(3){display:none}}`;
  const ICON = {
    time: '<path d="M12 21V3M9.5 5.500 12 3l2.500 2.500"/><path d="M6 19c0-2 12-1.500 12-4s-12-2-12-4.500S18 9 18 6.500"/>',
    sound:
      '<path d="M4 9.500h3.500L12 6v12l-4.500-3.500H4z"/><path class="w" d="M15.500 9.500c1.300 1.400 1.300 3.600 0 5M18 7c2.700 2.800 2.700 7.200 0 10"/>',
    tune: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9M4 12h12M20 12h0"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/><circle cx="18" cy="12" r="2"/>',
  };

  function mount(el, opt = {}) {
    const sim = Cosmos.create({
        seed: opt.seed,
        config: opt.config,
        ...read(opt.storage),
      }),
      w = sim.w,
      you = w.you,
      cfg = sim.cfg,
      C = Cosmos;
    const root = document.createElement("div");
    root.className = "cz";
    if (!document.getElementById("cz-css")) {
      const s = document.createElement("style");
      s.id = "cz-css";
      s.textContent = CSS;
      document.head.append(s);
    }
    root.innerHTML = `<canvas tabindex="0" aria-label="Space. Press anywhere and the planet falls toward your finger."></canvas>
 <div class="cz-read" aria-hidden="true"><div><span>mass</span><b data-r="m"></b></div><div><span>surface</span><b data-r="t"></b></div><div><span>your clock</span><b data-r="c"></b></div></div>
 <p class="cz-say" role="status"></p>
 <div class="cz-bar"><button data-b="time" aria-pressed="false" aria-label="Draw time as height" title="Draw time as height"><svg viewBox="0 0 24 24">${ICON.time}</svg></button><button data-b="sound" aria-pressed="true" aria-label="Sound" title="Sound"><svg viewBox="0 0 24 24">${ICON.sound}</svg></button><button data-b="tune" aria-expanded="false" aria-label="Change the physics" title="Change the physics"><svg viewBox="0 0 24 24">${ICON.tune}</svg></button></div>
 <section class="cz-panel" hidden aria-label="Change the physics"></section>`;
    el.append(root);
    const $ = (s) => root.querySelector(s),
      cv = $("canvas"),
      gl = cv.getContext("webgl2", {
        antialias: false,
        alpha: false,
        powerPreference: "high-performance",
      });
    if (!gl) {
      const d = document.createElement("div");
      d.className = "cz-off";
      d.textContent =
        "This game draws with WebGL 2, and this browser has it switched off.";
      root.append(d);
      return {
        sim,
        el: root,
        pause() {},
        resume() {},
        destroy() {
          root.remove();
        },
      };
    }
    const au = sound(opt.sound !== false),
      reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    function read(st) {
      try {
        const v = st && st.get && st.get();
        return v && v.aeon ? { aeon: v.aeon } : {};
      } catch {
        return {};
      }
    }
    const save = () => {
      try {
        opt.storage && opt.storage.set && opt.storage.set(sim.save());
      } catch {}
    };

    /* ---- GPU set-up ---- */
    let X,
      va,
      bufs,
      tex,
      LN = 0;
    const LMAX = 15000,
      LB = new Float32Array(LMAX * 12),
      DB = new Float32Array(C.NP * 8),
      GB = new Float32Array(160 * 8),
      TB = new Float32Array(C.GEO.N * 2);
    let GN = 0;
    function setup() {
      X = {};
      for (const k in SH) X[k] = program(gl, k);
      va = {};
      bufs = {};
      const vb = (d, use) => {
        const b = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, b);
        gl.bufferData(gl.ARRAY_BUFFER, d, use || gl.STATIC_DRAW);
        return b;
      };
      const vao = (name, prog, sets) => {
        const v = (va[name] = gl.createVertexArray());
        gl.bindVertexArray(v);
        for (const [b, stride, div, L] of sets) {
          gl.bindBuffer(gl.ARRAY_BUFFER, b);
          for (const [a, n, o] of L) {
            const i = X[prog].a[a];
            if (i === undefined || i < 0) continue;
            gl.enableVertexAttribArray(i);
            gl.vertexAttribPointer(i, n, gl.FLOAT, false, stride * 4, o * 4);
            gl.vertexAttribDivisor(i, div);
          }
        }
        gl.bindVertexArray(null);
      };
      const quad = vb(new Float32Array([0, -1, 0, 1, 1, -1, 1, 1])),
        sq = vb(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]));
      bufs.line = vb(LB.byteLength, gl.DYNAMIC_DRAW);
      vao("line", "line", [
        [quad, 2, 0, [["aC", 2, 0]]],
        [
          bufs.line,
          12,
          1,
          [
            ["aA", 3, 0],
            ["aB", 3, 3],
            ["aK", 4, 6],
            ["aW", 2, 10],
          ],
        ],
      ]);
      bufs.dust = vb(DB.byteLength, gl.DYNAMIC_DRAW);
      vao("dust", "dust", [
        [quad, 2, 0, [["aC", 2, 0]]],
        [
          bufs.dust,
          8,
          1,
          [
            ["aP", 4, 0],
            ["aG", 4, 4],
          ],
        ],
      ]);
      bufs.glow = vb(GB.byteLength, gl.DYNAMIC_DRAW);
      vao("glow", "glow", [
        [sq, 2, 0, [["aC", 2, 0]]],
        [
          bufs.glow,
          8,
          1,
          [
            ["aA", 4, 0],
            ["aK", 4, 4],
          ],
        ],
      ]);
      vao("star", "star", [[sq, 2, 0, [["aC", 2, 0]]]]);
      vao("hole", "hole", [[sq, 2, 0, [["aC", 2, 0]]]]);
      const A = [
        ["aP", 3, 0],
        ["aN", 3, 3],
        ["aB", 3, 6],
        ["aF", 3, 9],
        ["aI", 1, 12],
        ["aF2", 3, 13],
      ];
      va.n = {};
      for (const [k, d] of [
        ["d1", dome(1)],
        ["d2", dome(2)],
        ["d3", dome(3)],
        ["you", domeOf(C.GEO)],
      ]) {
        vao(k, "dome", [[vb(new Float32Array(d)), 16, 0, A]]);
        va.n[k] = d.length / 16;
      }
      const nx = 132,
        ny = 150,
        q = [],
        ix = [];
      for (let j = 0; j <= ny; j++)
        for (let i = 0; i <= nx; i++) q.push(i / nx - 0.5, j / ny - 0.5);
      for (let j = 0; j < ny; j++)
        for (let i = 0; i < nx; i++) {
          const a = j * (nx + 1) + i;
          ix.push(a, a + 1, a + nx + 1, a + 1, a + nx + 2, a + nx + 1);
        }
      vao("sheet", "sheet", [[vb(new Float32Array(q)), 2, 0, [["aQ", 2, 0]]]]);
      gl.bindVertexArray(va.sheet);
      const ib = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
      gl.bufferData(
        gl.ELEMENT_ARRAY_BUFFER,
        new Uint16Array(ix),
        gl.STATIC_DRAW,
      );
      gl.bindVertexArray(null);
      va.n.sheet = ix.length;
      const S = [];
      for (let i = 0; i < 520; i++)
        S.push(
          Math.random(),
          Math.random(),
          0.12 + 0.5 * Math.random() ** 2,
          Math.random(),
        );
      vao("sky", "sky", [[vb(new Float32Array(S)), 4, 0, [["aS", 4, 0]]]]);
      tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RG32F,
        C.GEO.N,
        1,
        0,
        gl.RG,
        gl.FLOAT,
        null,
      );
      for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
        gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
      for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
        gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
      gl.disable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    }
    setup();
    cv.addEventListener("webglcontextlost", (e) => e.preventDefault());
    cv.addEventListener("webglcontextrestored", setup);

    /* ---- camera: it stays with the star while you orbit, and with you when you leave ---- */
    let W = 1,
      H = 1,
      dpr = 1,
      qual = 1,
      top = 0;
    const cam = {
        x: 0,
        y: 125,
        s: 1,
        el: 0.86,
        tv: 0,
        want: 0,
        kx: 0,
        ky: 0,
        ku: 0,
        kv: 0,
        vx: 0,
        vy: 0,
        first: true,
      },
      F = 1500,
      M = new Float32Array(16);
    function size() {
      W = max(1, root.clientWidth);
      H = max(1, root.clientHeight);
      dpr = min(opt.maxDpr || 2, devicePixelRatio || 1) * qual;
      cv.width = round(W * dpr);
      cv.height = round(H * dpr);
    }
    const ro = new ResizeObserver(size);
    ro.observe(root);
    size();
    function matrix() {
      const a = F / (W / 2),
        b = F / (H / 2),
        s = sin(cam.el),
        c = cos(cam.el),
        D = F * cam.s,
        o = (cam.oy = mix(0.0, -0.34, cam.tv)),
        x = cam.x + cam.kx,
        y = cam.y + cam.ky;
      M.set([
        a,
        0,
        0,
        0,
        0,
        -s * b - o * c,
        0,
        -c,
        0,
        c * b - o * s,
        0,
        -s,
        -x * a,
        y * s * b + o * (D + y * c),
        0,
        D + y * c,
      ]);
    }
    function pick(px, py) {
      const n = ((px / (W / 2) - 1) * (W / 2)) / F,
        m = ((1 - py / (H / 2) - (cam.oy || 0)) * (H / 2)) / F,
        s = sin(cam.el),
        c = cos(cam.el),
        D = F * cam.s;
      let z = 0,
        x = 0,
        y = 0;
      for (let i = 0; i < 4; i++) {
        const Y = (z * (c + m * s) - m * D) / max(0.12, s - m * c),
          d = max(D * 0.2, D - Y * c - z * s);
        x = cam.x + n * d;
        y = cam.y + Y;
        z = -sheet(x, y).z;
      }
      return { x, y };
    }
    const wells = [],
      DEEP = 2;
    let bubble = 1150; // the sheet is drawn DEEP times deeper than it is
    function choose() {
      const c2 = (cfg.C * w.space.C) ** 2,
        L = [];
      for (const b of w.big) {
        const d = hypot(b.x - cam.x, b.y - cam.y);
        if (d > 1900) continue;
        L.push([b.you || b.k !== "planet" ? d * 0.01 : d / (0.2 + b.m), b]);
      }
      L.sort((a, b) => a[0] - b[0]);
      wells.length = 0;
      for (const [, b] of L.slice(0, NB)) {
        const mu = b.gm / c2;
        wells.push({
          b,
          x: b.x,
          y: b.y,
          mu,
          R: b.k === "hole" ? mu * 0.5 : b.r,
        });
      }
    }
    const own = (mu, r) => {
        const s = sqrt(max(r, 1.5)),
          L = sqrt(bubble);
        return (
          sqrt(8 * mu) * ((L - s) ** 2 / (2 * L) + (mu / 2) * (1 / s - 1 / L))
        );
      },
      deep = (mu, r) => own(mu, r) * DEEP;
    function sheet(x, y, skip) {
      let z = 0,
        U = 0;
      for (const q of wells) {
        if (q.b === skip) continue;
        let r = hypot(x - q.x, y - q.y);
        if (r > bubble) continue;
        if (r < q.R) r = 0.5 * (q.R + (r * r) / q.R);
        z += own(q.mu, r);
        U += q.mu * (1 / max(r, 1.5) - 1 / bubble);
      }
      return { z: z * DEEP, U };
    }
    const clock = (U) => {
        U = min(U, 1.99);
        return (2 - U) / (2 + U);
      },
      tint = (U) => {
        const t = 1 - clock(U),
          a = ss(0.02, 0.13, t),
          b = ss(0.12, 0.42, t);
        return [
          mix(mix(0.72, 1, a), 0.95, b),
          mix(mix(0.86, 0.74, a), 0.24, b),
          mix(mix(1, 0.45, a), 0.14, b),
        ];
      };
    let host = null;
    function follow(dt) {
      // who holds you?
      let s = null,
        bf = 0;
      for (const b of w.big) {
        if (b.you || b.k === "planet") continue;
        const d = hypot(b.x - you.x, b.y - you.y),
          f = b.gm / (d * d);
        if (d < 980 && f > bf) {
          bf = f;
          s = b;
        }
      }
      host = s;
      let cx = you.x + (you.vx || 0) * 0.32,
        cy = you.y + (you.vy || 0) * 0.32;
      if (s) {
        const p = s.pin && s.pin.mate ? s.pin : s,
          d = hypot(you.x - p.x, you.y - p.y) || 1,
          E =
            0.5 * ((you.vx - s.vx) ** 2 + (you.vy - s.vy) ** 2) -
            (s.gm / d) * (p === s ? 1 : 2),
          h = ss(8000, -6000, E) * ss(900, 560, d),
          rx = max(60, (W * cam.s) / 2 - 58 * cam.s - you.r),
          ry = max(60, ((H * cam.s) / 2 - 104 * cam.s - you.r) / sin(cam.el)),
          k = max(
            0,
            1 - 1 / max(1, hypot((you.x - p.x) / rx, (you.y - p.y) / ry)),
          );
        cx = mix(cx, p.x + (you.x - p.x) * k, h);
        cy = mix(cy, p.y + (you.y - p.y) * k, h);
      }
      const th = w.mode === "throat" ? w.ft / 2.3 : 0;
      if (th) {
        cx = w.th.x;
        cy = w.th.y;
      }
      const small = min(W, H),
        sp = hypot(you.vx || 0, you.vy || 0),
        base = cl(520 / small, 0.72, 1.22) * (small < 520 ? 0.87 : 1),
        S =
          base *
          (1 +
            (0.36 * log(max(1, you.r / 22))) / log(2) +
            0.16 * min(1, sp / 520)) *
          (you.k === "hole" ? 1.32 : you.k === "star" ? 1.12 : 1) *
          (1 + cam.tv * 0.42);
      const e = cam.first ? 1 : ease(th ? 7 : 2.6, dt),
        px = cam.x,
        py = cam.y;
      cam.x += (cx - cam.x) * e;
      cam.y += (cy - cam.y) * e;
      if (!cam.first && dt > 0) {
        cam.vx = mix(cam.vx, (cam.x - px) / dt, 0.2);
        cam.vy = mix(cam.vy, (cam.y - py) / dt, 0.2);
      }
      cam.s += (S - cam.s) * (cam.first ? 1 : ease(1.4, dt));
      cam.first = false;
      cam.tv += (cam.want - cam.tv) * ease(3.4, dt);
      if (abs(cam.want - cam.tv) < 0.002) cam.tv = cam.want;
      cam.dive = mix(cam.dive || 0, th ? 1 : 0, ease(th ? 4.5 : 2.2, dt));
      cam.el = mix(mix(0.86, 0.33, cam.tv), 1.52, cam.dive);
      cam.ku += (-cam.kx * 160 - cam.ku * 15) * dt;
      cam.kv += (-cam.ky * 160 - cam.kv * 15) * dt;
      cam.kx += cam.ku * dt;
      cam.ky += cam.kv * dt;
    }

    /* ---- fingers ---- */
    const P = new Map(),
      keys = new Set();
    let touched = 0,
      lifted = 0;
    const pt = (e) => {
      const r = cv.getBoundingClientRect();
      return [
        ((e.clientX - r.left) * W) / r.width,
        ((e.clientY - r.top) * H) / r.height,
      ];
    };
    cv.addEventListener("pointerdown", (e) => {
      if (e.button > 0 || P.size > 3) return;
      try {
        cv.setPointerCapture(e.pointerId);
      } catch {}
      const [x, y] = pt(e);
      P.set(e.pointerId, { x, y, u: 0, v: 0, t: performance.now() });
      touched++;
      au.wake();
      closeTune();
      e.preventDefault();
    });
    cv.addEventListener("pointermove", (e) => {
      const p = P.get(e.pointerId);
      if (!p) return;
      const [x, y] = pt(e),
        n = performance.now(),
        d = max(8, n - p.t) / 1000;
      p.u = mix(p.u, (x - p.x) / d, 0.45);
      p.v = mix(p.v, (y - p.y) / d, 0.45);
      p.x = x;
      p.y = y;
      p.t = n;
    });
    const up = (e) => {
      if (P.delete(e.pointerId)) {
        lifted++;
        au.wake();
      }
    };
    for (const k of ["pointerup", "pointercancel", "lostpointercapture"])
      cv.addEventListener(k, up);
    cv.addEventListener("contextmenu", (e) => e.preventDefault());
    const KEY = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
      KeyA: [-1, 0],
      KeyD: [1, 0],
      KeyW: [0, -1],
      KeyS: [0, 1],
    };
    const kd = (e) => {
        if (
          opt.keys === false ||
          (e.target.closest && e.target.closest(".cz-panel"))
        )
          return;
        if (KEY[e.code]) {
          keys.add(e.code);
          au.wake();
          e.preventDefault();
        } else if (e.code === "KeyT") press("time");
        else if (e.code === "KeyM") press("sound");
      },
      ku = (e) => {
        if (keys.delete(e.code)) {
          lifted++;
          touched++;
        }
      };
    addEventListener("keydown", kd);
    addEventListener("keyup", ku);
    const blur = () => {
      P.clear();
      keys.clear();
    };
    addEventListener("blur", blur);
    function dents() {
      const L = [],
        now = performance.now();
      for (const [id, p] of P) {
        const q = pick(p.x, p.y),
          f = now - p.t > 70 ? 0 : 1;
        L.push({ id, ...q, vx: p.u * cam.s * f, vy: p.v * cam.s * f });
      }
      if (keys.size) {
        let x = 0,
          y = 0;
        for (const k of keys) {
          x += KEY[k][0];
          y += KEY[k][1];
        }
        const l = hypot(x, y);
        if (l)
          L.push({
            id: "k",
            x: you.x + (x / l) * 150 * cam.s,
            y: you.y + (y / l) * 150 * cam.s,
            vx: 0,
            vy: 0,
          });
      }
      return L;
    }

    /* ---- lines, light, and what happened ---- */
    const seg = (x0, y0, h0, x1, y1, h1, c, a0, a1, wd) => {
      if (LN >= LMAX) return;
      const i = LN++ * 12;
      LB[i] = x0;
      LB[i + 1] = y0;
      LB[i + 2] = h0;
      LB[i + 3] = x1;
      LB[i + 4] = y1;
      LB[i + 5] = h1;
      LB[i + 6] = c[0];
      LB[i + 7] = c[1];
      LB[i + 8] = c[2];
      LB[i + 9] = a0;
      LB[i + 10] = wd * dpr * 0.56;
      LB[i + 11] = a1;
    };
    const circle = (x, y, r, c, a, wd, n = 48, from = 0, to = TAU, h = 0) => {
      let px = x + cos(from) * r,
        py = y + sin(from) * r;
      for (let i = 1; i <= n; i++) {
        const t = from + ((to - from) * i) / n,
          qx = x + cos(t) * r,
          qy = y + sin(t) * r;
        seg(px, py, h, qx, qy, h, c, a, a, wd);
        px = qx;
        py = qy;
      }
    };
    const glow = (x, y, z, s, c, a, k) => {
      if (GN >= 160) return;
      const i = GN++ * 8;
      GB[i] = x;
      GB[i + 1] = y;
      GB[i + 2] = z;
      GB[i + 3] = s;
      GB[i + 4] = c[0] * a;
      GB[i + 5] = c[1] * a;
      GB[i + 6] = c[2] * a;
      GB[i + 7] = k;
    };
    const warm = (T) => heat(T).map((v, i, a) => (v / Math.max(...a)) ** 1.7),
      PALE = [0.7, 0.84, 0.98],
      WHITE = [0.94, 0.97, 1];
    const flashes = [],
      shocks = [],
      rip = [],
      strings = new Map();
    let stop = 0,
      T0 = 0,
      white = 0;
    const wave = (x, y, A) => {
        rip.push({ x, y, t: T0, A });
        if (rip.length > 6) rip.shift();
      },
      flash = (x, y, T, s, life = 0.5) => {
        flashes.push({ x, y, T, s, t: T0, life });
        if (flashes.length > 24) flashes.shift();
      },
      shock = (x, y, T, v, a = 0.8, life = 0.9) => {
        shocks.push({ x, y, T, v, a, t: T0, life });
        if (shocks.length > 14) shocks.shift();
      };
    const pan = (x) => cl((x - cam.x) / (W * cam.s * 0.5), -1, 1),
      near = (x, y) =>
        cl(1 - hypot(x - cam.x, y - cam.y) / (1100 * cam.s), 0, 1),
      buzz = (n) => {
        try {
          navigator.vibrate && navigator.vibrate(n);
        } catch {}
      };
    let said = 0;
    const say = (s, ms = 5000) => {
      const p = $(".cz-say");
      p.textContent = s;
      p.classList.add("on");
      said = ms ? performance.now() + ms : Infinity;
    };
    function hear(e) {
      const n = e.x === undefined ? 1 : near(e.x, e.y),
        p = e.x === undefined ? 0 : pan(e.x);
      switch (e.type) {
        case "merge":
        case "graze": {
          const E = e.E || 1,
            k = cl(log(1 + E / 90) / 6, 0, 1.25);
          if (n <= 0 && !e.you) break;
          const T = cl(1500 + (E * 1.1) / (e.m + 0.05), 1600, 11000),
            q = e.you ? 1 : 0.5 * n;
          flash(
            e.x,
            e.y,
            T * 0.7,
            (9 + 34 * k) * (e.you ? 1 : 0.8),
            0.28 + 0.4 * k,
          );
          if (k > 0.12)
            shock(e.x, e.y, T, 260 + 420 * k, 0.75 * q, 0.45 + 0.5 * k);
          if (k > 0.2) wave(e.x, e.y, (2 + 13 * k) * q);
          au.ring(
            e.k === "star" ? 55 : (98 * 22) / max(12, e.r),
            (0.08 + 0.38 * k) * q,
            cl(E / 9000, 0, 1),
            p,
          );
          if (e.you) {
            if (e.m > 0.12 * you.m) stop = min(0.085, 0.03 + 0.05 * k);
            const a = cl(26 * k, 0, 22) * (reduce ? 0 : 1);
            if (e.nx !== undefined) {
              cam.ku -= e.nx * a * 14;
              cam.kv -= e.ny * a * 14;
            }
            if (k > 0.25) buzz(round(12 + 40 * k));
          }
          break;
        }
        case "eat":
          if (Math.random() < 0.35)
            au.tick(
              294 * (1 + floor(Math.random() * 3)),
              0.012 + 0.02 * min(1, e.m * 8),
              p,
            );
          break;
        case "beat": {
          const q = strings.get(e.b);
          if (q) {
            e.hz = q.f;
            if (n > 0.05) au.pluck(q.f, 0.08 + 0.18 * n, p * 0.7);
          }
          break;
        }
        case "swallow":
        case "plunge":
          if (n > 0) {
            flash(
              e.x,
              e.y,
              e.type === "plunge" ? 5200 : 9000,
              20 + 40 * cbrt(e.m),
              0.5,
            );
            if (e.hole) {
              wave(e.x, e.y, 34);
              shock(e.x, e.y, 9000, 900, 0.9, 1.4);
              au.ring(55, 0.5, 0.4, p);
              stop = 0.1;
              buzz([20, 30, 60]);
            } else if (e.m > 0.04) au.ring(61, 0.1 + 0.12 * n, 0.2, p);
          }
          break;
        case "tear":
          if (n > 0) au.ring(73, 0.14 * n, 0.1, p);
          break;
        case "disrupt":
          wave(e.x, e.y, 22);
          flash(e.x, e.y, 9000, 190, 1.2);
          shock(e.x, e.y, 9500, 520, 0.9, 1.3);
          au.swell(55, 0.34, 3.4, 0.75);
          buzz(60);
          break;
        case "roche":
          au.ring(49, 0.26, 0.5, 0);
          buzz(20);
          break;
        case "rewind":
          au.swell(196, 0.22, 1.2, 0.5);
          shock(e.x, e.y, 5200, 300, 0.5, 0.7);
          strings.forEach((q) => (q.side = 0));
          break;
        case "resume":
          au.pluck(293, 0.5);
          break;
        case "stage": {
          const x = you.x,
            y = you.y;
          if (e.s === "giant") {
            wave(x, y, 9);
            shock(x, y, 2600, 300, 0.7, 1);
            au.swell(73.4, 0.3, 3, 1);
            au.pluck(220, 0.7);
            au.pluck(330, 0.6);
          }
          if (e.s === "star") {
            wave(x, y, 26);
            flash(x, y, 8000, 420, 1.5);
            shock(x, y, 7000, 620, 1, 1.5);
            white = 0.55;
            au.swell(73.4, 0.5, 5, 2);
            for (let i = 0; i < 5; i++)
              setTimeout(
                () =>
                  au.pluck([147, 220, 294, 367, 440][i], 0.8, (i - 2) * 0.3),
                i * 110,
              );
          }
          if (e.s === "dwarf") {
            wave(x, y, 16);
            flash(x, y, 12000, 300, 1.6);
            au.swell(147, 0.35, 5, 0.5);
          }
          if (e.s === "hole") {
            wave(x, y, 46);
            flash(x, y, 16000, 900, 2.2);
            shock(x, y, 14000, 1000, 1.2, 2);
            shock(x, y, 9000, 560, 1, 2.4);
            white = 0.9;
            stop = 0.12;
            au.ring(55, 0.6, 1);
            au.swell(55, 0.55, 6, 0.5);
          }
          buzz([30, 40, 90]);
          break;
        }
        case "collapse":
          au.swell(147, 0.4, 1.4, 3);
          break;
        case "throat":
          au.swell(110, 0.42, 2.2, e.crunch ? 0.25 : 4);
          strings.clear();
          break;
        case "arrive":
        case "aeon":
          cam.first = true;
          white = 0.8;
          strings.clear();
          rip.length = flashes.length = shocks.length = 0;
          au.swell(146.8, 0.4, 4, 1);
          au.pluck(293, 0.8);
          save();
          break;
        case "evaporate":
          wave(e.x, e.y, 40);
          flash(e.x, e.y, 20000, 1100, 3);
          white = 0.8;
          au.swell(587, 0.32, 5, 2);
          break;
        case "signal":
          setTimeout(
            () => say(e.text, 7000),
            (1000 * e.d) / (cfg.C * w.space.C),
          );
          break;
      }
    }

    /* ---- orbits are strings ---- */
    function orbits(dt) {
      const c2 = (cfg.C * w.space.C) ** 2,
        play = w.mode === "play";
      for (const b of strings.keys())
        if (b.gone || !w.big.includes(b)) strings.delete(b);
      for (const b of w.big) {
        const s = b.host;
        if (!s || b.you || s.gone || s.k === "planet") continue;
        const x = b.x - s.x,
          y = b.y - s.y,
          u = b.vx - s.vx,
          v = b.vy - s.vy,
          r = hypot(x, y),
          gm = (s.gm + b.gm) / (1 + s.gm / (2 * c2 * r)) ** 6,
          v2 = u * u + v * v,
          rv = x * u + y * v,
          ex = ((v2 - gm / r) * x - rv * u) / gm,
          ey = ((v2 - gm / r) * y - rv * v) / gm,
          e = hypot(ex, ey),
          a = 1 / (2 / r - v2 / gm);
        if (!(a > 0) || e > 0.85 || a > 1300) {
          strings.delete(b);
          continue;
        }
        let q = strings.get(b);
        if (!q)
          strings.set(
            b,
            (q = { A: 0, t: -9, th: 0, side: 0, ex, ey, p: a * (1 - e * e) }),
          );
        q.ex = ex;
        q.ey = ey;
        q.p = a * (1 - e * e);
        q.f = au.ROOT * ((s.k === "star" ? C.starHz(s.m) : 250) / a) ** 1.5;
        const yx = you.x - s.x,
          yy = you.y - s.y,
          yr = hypot(yx, yy),
          th = atan2(yy, yx),
          d = yr - q.p / (1 + ex * cos(th) + ey * sin(th)),
          side = play ? Math.sign(d) : 0;
        if (
          q.side &&
          side &&
          side !== q.side &&
          abs(d) < 70 &&
          T0 - q.t > 0.28
        ) {
          const f = cl(abs(d - q.d) / max(dt, 0.004) / 260, 0.12, 1);
          q.A = 7 + 13 * f;
          q.t = T0;
          q.th = th;
          au.pluck(q.f, 0.22 + 0.6 * f, pan(you.x));
          opt.onEvent &&
            opt.onEvent({
              type: "pluck",
              hz: q.f,
              force: f,
              x: you.x,
              y: you.y,
            });
          wave(you.x, you.y, 1.2 * f);
        }
        q.side = side;
        q.d = d;
        const age = T0 - q.t,
          A = age < 3.2 ? q.A * exp(-1.25 * age) : 0,
          n = A > 0.2 ? 132 : 76,
          al =
            (0.34 + 0.6 * cl(A / 10, 0, 1)) *
            (1 - 0.75 * cam.tv) *
            ss(1500, 900, hypot(s.x - cam.x, s.y - cam.y) / cam.s);
        if (al < 0.01) continue;
        let px, py;
        for (let i = 0; i <= n; i++) {
          const t = (TAU * i) / n;
          let R = q.p / (1 + ex * cos(t) + ey * sin(t));
          if (A > 0.2) {
            let z = 0;
            for (const m of [-1, 1]) {
              let k = t - q.th - m * 2.5 * age;
              k = atan2(sin(k), cos(k));
              z += exp(-(k * k) / 0.09) * cos(k * 21);
            }
            R += A * z;
          }
          const qx = s.x + cos(t) * R,
            qy = s.y + sin(t) * R;
          if (i) seg(px, py, 0, qx, qy, 0, PALE, al, al, A > 0.2 ? 1.5 : 1.1);
          px = qx;
          py = qy;
        }
      }
    }

    /* ---- worldlines: where everything has been, where it will be, and all the ways you could still go ---- */
    let fut = null,
      fanA = 0,
      fanD = null,
      skip = 0;
    function paths(dt) {
      if (w.mode === "throat" || w.mode === "fade") return;
      const tv = cam.tv,
        KT = ((H * cam.s * 0.6) / 7.5) * tv,
        pressing = w.dents.some((d) => !d.free) ? 1 : 0,
        quiet = you.k === "hole" ? 0.6 : 1;
      fut = sim.future(mix(4.6, 7.5, tv));
      const f = fut,
        st = 4;
      let px = you.x,
        py = you.y,
        ph = 0;
      const muY = you.gm / (cfg.C * w.space.C) ** 2,
        sit = deep(muY, you.r) - 0.45 * you.r,
        up = (x, y) => {
          const d = hypot(x - you.x, y - you.y);
          return (
            (d < bubble ? deep(muY, max(you.r, d)) : 0) -
            sit * exp(-(d * d) / (6 * you.r * you.r))
          );
        };
      ph = up(px, py);
      for (let i = st - 1; i < f.n; i += st) {
        const x = f.x[i],
          y = f.y[i],
          q = i / (f.n + 30),
          h = KT * (i + 1) * f.h + up(x, y),
          c = tint(sheet(x, y, you).U),
          a =
            0.95 *
            (1 - q) ** 0.8 *
            quiet *
            (hypot(x - you.x, y - you.y) < you.r ? 0 : 1);
        seg(px, py, ph, x, y, h, c, a, a, 2.1);
        px = x;
        py = y;
        ph = h;
      }
      for (let i = 59; i < f.n - 1; i += 60) {
        const dx = f.x[i + 1] - f.x[i - 1],
          dy = f.y[i + 1] - f.y[i - 1],
          l = hypot(dx, dy) || 1,
          e = 5 * cam.s,
          h = KT * (i + 1) * f.h + up(f.x[i], f.y[i]);
        seg(
          f.x[i] - (dy / l) * e,
          f.y[i] + (dx / l) * e,
          h,
          f.x[i] + (dy / l) * e,
          f.y[i] - (dx / l) * e,
          h,
          WHITE,
          0.8 * (1 - i / f.n) ** 0.6,
          0.8 * (1 - i / f.n) ** 0.6,
          1.6,
        );
      }
      if (f.hit) {
        const h = f.hit,
          b = h.b,
          i = f.n - 1,
          z = KT * f.n * f.h,
          x = f.x[i],
          y = f.y[i],
          o = f.others.find((q) => q.b === b),
          bx = o ? o.x : b.x,
          by = o ? o.y : b.y;
        circle(x, y, you.r, WHITE, 0.42, 1.2, 36, 0, TAU, z);
        if (b.k === "planet") {
          const v = h.v || 0,
            E = 0.5 * (h.mu || 0) * v * v,
            T = you.Ti + E / ((h.M || 1) * cfg.CP),
            c = heat(max(1100, T * 1.5 + 400)),
            g = h.graze;
          circle(bx, by, b.r, WHITE, 0.42, 1.2, 30, 0, TAU, z);
          const R = C.rad((h.M || 1) * (h.f || 1), "planet") + 7 * cam.s,
            mx = x + ((bx - x) * b.m) / (b.m + you.m),
            my = y + ((by - y) * b.m) / (b.m + you.m);
          if (g)
            for (const a of [0, PI])
              circle(mx, my, R, c, 0.8, 1.8, 12, a + 0.5 + T0, a + 1.9 + T0, z);
          else {
            const n = h.f < 0.72 ? 9 : 1;
            for (let k = 0; k < n; k++)
              circle(
                mx,
                my,
                R * (n > 1 ? 1.1 : 1),
                c,
                0.85,
                1.8,
                n > 1 ? 4 : 44,
                (TAU * k) / n,
                (TAU * (k + (n > 1 ? 0.5 : 1))) / n,
                z,
              );
          }
        } else
          circle(
            bx,
            by,
            b.r + 7 * cam.s,
            b.k === "hole" ? [0.95, 0.25, 0.15] : heat(C.starT(b.m)),
            0.7,
            1.8,
            48,
            0,
            TAU,
            z,
          );
      }
      // many futures at once: brightness is the phase of the action along each path, so they interfere
      fanA += ((pressing ? 0.75 : 0) - fanA) * ease(pressing ? 7 : 4, dt);
      const fa = max(fanA, tv * 0.8);
      if (fa > 0.02) {
        const k = tv > 0.1 ? 84 : 72;
        if (!fanD || skip++ % 2 === 0 || fanD.k !== k)
          fanD = sim.fan(k, mix(46, 70, tv), mix(1.5, 5.6, tv));
        const d = fanD,
          hh = d.h;
        let m0 = 1e12,
          m1 = -1e12;
        for (let s = 0; s < d.k; s++)
          if (d.m[s] === d.n) {
            m0 = min(m0, d.a[s]);
            m1 = max(m1, d.a[s]);
          }
        const hb = max(1, m1 - m0) / 22; // Planck's constant, chosen so that a few fringes fit around you
        for (let s = 0; s < d.k; s++) {
          const n = d.m[s],
            ph = 0.5 + 0.5 * cos((d.a[s] - m0) / hb - T0 * 1.8),
            c = [mix(0.36, 0.7, ph), mix(0.58, 0.9, ph), 1],
            al = fa * (0.05 + 0.42 * ph * ph);
          let x0 = you.x,
            y0 = you.y,
            z0 = up(x0, y0);
          for (let i = 0; i < n; i += 2) {
            const x = d.x[s * d.n + i],
              y = d.y[s * d.n + i],
              z = KT * (i + 1) * hh + up(x, y),
              a = al * (1 - i / d.n);
            if (hypot(x - you.x, y - you.y) > you.r)
              seg(x0, y0, z0, x, y, z, c, a, a, 1);
            x0 = x;
            y0 = y;
            z0 = z;
          }
        }
      }
      // the past
      const H0 = w.hist,
        N = H0.length,
        back = round(mix(18, 100, tv)),
        last = new Map(),
        stp = tv > 0.05 ? 2 : 1;
      for (let j = N - 1; j >= max(0, N - back); j -= stp) {
        const q = H0[j],
          h = KT * (q.t - w.t),
          k = (N - 1 - j) / back;
        for (const [b, v] of q.b) {
          if (
            !b.you &&
            (tv < 0.02 || (b.k === "planet" && b.m < 0.03) || b.gone)
          )
            continue;
          const o = last.get(b);
          if (b.you) {
            const p = o || [you.x, you.y, 0],
              a = 0.55 * (1 - k) * (o ? 1 : 0.6);
            seg(p[0], p[1], p[2], v[0], v[1], h, PALE, a, a, 1.6);
          } else if (o)
            seg(
              o[0],
              o[1],
              o[2],
              v[0],
              v[1],
              h,
              b.k === "star" ? heat(C.starT(b.m)) : PALE,
              (b.k === "star" ? 0.5 : 0.3) * tv * (1 - k),
              (b.k === "star" ? 0.5 : 0.3) * tv * (1 - k),
              b.k === "star" ? 2 : 1.2,
            );
          last.set(b, [v[0], v[1], h]);
        }
      }
      if (tv > 0.02)
        for (const o of f.others) {
          if (o.b.m < 0.03) continue;
          const c =
              o.b.k === "star"
                ? heat(C.starT(o.b.m))
                : o.b.k === "hole"
                  ? [0.9, 0.25, 0.15]
                  : PALE,
            wd = o.b.k === "planet" ? 1.3 : 2;
          let x0 = o.b.x,
            y0 = o.b.y,
            z0 = 0;
          for (let i = 5; i < f.n; i += 6) {
            const x = o.X[i],
              y = o.Y[i],
              z = KT * (i + 1) * f.h,
              a = tv * (o.b.k === "planet" ? 0.42 : 0.6) * (1 - i / (f.n + 40));
            seg(x0, y0, z0, x, y, z, c, a, a, wd);
            x0 = x;
            y0 = y;
            z0 = z;
          }
        }
    }

    /* ---- how far to the next state: an arc around you, no numbers ---- */
    function gauge() {
      if (w.mode === "throat" || w.mode === "fade") return;
      const m = you.m,
        r =
          (you.k === "hole"
            ? (5.2 * you.gm) / (cfg.C * w.space.C) ** 2
            : you.r) +
          15 * cam.s,
        a0 = -PI / 2,
        arc = (R, k, c, a, wd) =>
          circle(
            you.x,
            you.y,
            R,
            c,
            a,
            wd,
            max(3, round(72 * abs(k))),
            a0,
            a0 + TAU * k,
          );
      if (you.k === "planet") {
        const g = m >= cfg.GIANT,
          k = cl(
            g
              ? log(m / cfg.GIANT) / log(cfg.STAR / cfg.GIANT)
              : log(max(m, 1)) / log(cfg.GIANT),
            0,
            1,
          );
        arc(r, 1, PALE, 0.13, 1.1);
        arc(r, k, g ? [1, 0.72, 0.55] : WHITE, 0.6, 1.7);
      } else if (you.k === "star") {
        const c = heat(C.starT(m)),
          k = cl(log(m / cfg.STAR) / log(cfg.NOVA / cfg.STAR), 0, 1);
        arc(r + 4 * cam.s, 1, c, 0.14, 1.1);
        arc(r + 4 * cam.s, cl(you.fuel, 0, 1), c, 0.8, 2.4);
        arc(r + 12 * cam.s, 1, PALE, 0.1, 1);
        arc(r + 12 * cam.s, k, WHITE, 0.7, 1.6);
      } else {
        const k = cl(log(max(m, 5) / 5) / log(cfg.CRUNCH / 5), 0, 1);
        arc(r, 1, [1, 0.5, 0.3], 0.16, 1.1);
        arc(r, k, [1, 0.86, 0.7], 0.8, 2);
      }
    }

    /* ---- one picture ---- */
    const rgb = (h) =>
        [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 160),
      HUES = C.HUE.map(rgb),
      zero = [0, 0, 0];
    let cubes = {};
    function paint(dt) {
      const c1 = cfg.C * w.space.C,
        c2 = c1 * c1,
        th = w.mode === "throat" ? cl(w.ft / 2.3, 0, 1) : 0,
        fade = w.mode === "fade" ? ss(3.4, 1.2, w.ft) : 1,
        A = (1 - ss(0, 0.35, th)) * fade;
      LN = GN = 0;
      const zr = (b, k = 0.45) =>
        -(sheet(b.x, b.y, b).z + deep(b.gm / c2, b.r)) + b.r * k;
      if (A > 0.01) {
        orbits(dt);
        paths(dt);
        gauge();
      }
      for (let i = shocks.length; i--; ) {
        const s = shocks[i],
          a = (T0 - s.t) / s.life;
        if (a > 1) {
          shocks.splice(i, 1);
          continue;
        }
        const T = s.T * exp(-2.2 * a),
          c = T > 1300 ? heat(T) : PALE;
        circle(
          s.x,
          s.y,
          8 + s.v * (T0 - s.t) * (1 - 0.35 * a),
          c,
          s.a * (1 - a) ** 1.6,
          2.2 - a,
          64,
        );
      }
      if (!touched && w.t > 0.8) {
        const l = hypot(you.vx, you.vy) || 1,
          x = you.x + (you.vx / l) * 96 * cam.s,
          y = you.y + (you.vy / l) * 96 * cam.s - 34 * cam.s,
          k = (T0 * 0.7) % 1;
        for (let i = 0; i < 3; i++) {
          const q = (k + i / 3) % 1;
          circle(
            x,
            y,
            (8 + 58 * (1 - q)) * cam.s,
            WHITE,
            0.6 * sin(q * PI),
            1.4,
            40,
          );
        }
      }
      for (const d of w.dents)
        if (d.k > 0.02) {
          const z = -sheet(d.x, d.y).z,
            r = (d.free ? 18 : 30) * cam.s * (1.25 - 0.25 * d.k);
          circle(d.x, d.y, r, WHITE, 0.62 * d.k, -1.4, 40, 0, TAU, z);
          glow(d.x, d.y, z, 64 * cam.s, PALE, 0.1 * d.k, 6);
        } // the ring sits at your fingertip, the cone hangs below it
      // inside a hole there is room for more dimensions
      const box = (x, y, z, R, n, c, a, wd, t) => {
          const q = cubes[n] || (cubes[n] = ncube(n)),
            V = turnCube(q, t);
          for (const [i, j] of q.E) {
            const p = V[i],
              s = V[j],
              k = 0.45 + (0.55 * (p[2] + s[2] + 2)) / 4;
            seg(
              x + p[0] * R,
              y + p[1] * R * 1.1,
              z + p[2] * R,
              x + s[0] * R,
              y + s[1] * R * 1.1,
              z + s[2] * R,
              c,
              a * k,
              a * k,
              -wd,
            );
          }
        },
        ND = 4 + min(3, w.aeon - 1),
        L1 = LN;
      let holes = [];
      for (const b of w.big)
        if (b.k === "hole") {
          const mu = b.gm / c2,
            R = 5.2 * mu;
          holes.push({
            b,
            mu,
            R,
            z: -(sheet(b.x, b.y, b).z + deep(mu, R)) + (b.you ? R * 0.25 : 0),
          });
        }
      for (const h of holes)
        if (!h.b.you && hypot(h.b.x - cam.x, h.b.y - cam.y) < 1500)
          box(
            h.b.x,
            h.b.y,
            h.z,
            h.R * 0.54,
            ND,
            [1, 0.3, 0.18],
            0.42 * A,
            1,
            T0 * 0.9,
          );
      if (th) {
        // an Einstein-Rosen bridge, seen from inside: red behind you, blue ahead
        const q = w.th,
          mu = (cfg.G * w.space.G * q.m) / c2,
          R0 = 5.2 * mu,
          D = F * cam.s,
          H0 = 1.05 * D,
          lift = mix(-H0, H0 * 1.02, th ** 1.15),
          cz = -120 * cam.s,
          k0 = sin(min(1, th * 1.02) * PI) ** 0.5,
          NR = 30,
          NM = 26,
          el = sin(cam.el),
          prof = (s) => [R0 * (0.34 + 2.4 * s * s), cz - s * H0 + lift],
          col = (s) =>
            s < 0
              ? [1, mix(0.92, 0.28, -s), mix(0.88, 0.16, -s)]
              : [mix(1, 0.36, s), mix(0.95, 0.68, s), 1],
          vis = (z) => {
            const d = 1 - (z * el) / D;
            return d < 0.06 ? 0 : min(1, (d - 0.06) * 5) * ss(2.6, 1.2, d);
          },
          tw = q.crunch ? 2.4 : 1.1;
        let pr = null;
        for (let i = 0; i <= NR; i++) {
          const s = (i / NR) * 2 - 1,
            [r, z] = prof(s),
            a = vis(z) * k0;
          if (a > 0.01) {
            circle(
              q.x,
              q.y,
              r,
              col(s),
              a * (i % 5 ? 0.34 : 0.75),
              i % 5 ? -1 : -1.6,
              60,
              0,
              TAU,
              z,
            );
            if (pr && pr[3] > 0.01)
              for (let j = 0; j < NM; j++) {
                const t0 = (TAU * j) / NM + pr[0] * tw,
                  t1 = (TAU * j) / NM + s * tw;
                seg(
                  q.x + cos(t0) * pr[1],
                  q.y + sin(t0) * pr[1],
                  pr[2],
                  q.x + cos(t1) * r,
                  q.y + sin(t1) * r,
                  z,
                  col(s),
                  pr[3] * 0.42,
                  a * 0.42,
                  -1.1,
                );
              }
          }
          pr = [s, r, z, a];
        }
        box(
          q.x,
          q.y,
          cz + lift,
          R0 * 0.95,
          ND + (q.crunch ? 1 : 0),
          [1, 0.96, 0.92],
          vis(cz + lift) * k0 * 0.9,
          1.4,
          T0 * 1.5,
        );
      }
      // grains
      const Q = w.P;
      let n = 0;
      for (let i = 0; i < Q.n; i++) {
        const x = Q.x[i],
          y = Q.y[i];
        const j = n++ * 8;
        DB[j] = x;
        DB[j + 1] = y;
        DB[j + 2] = Q.u[i];
        DB[j + 3] = Q.v[i];
        DB[j + 4] = Q.g[i];
        DB[j + 5] = Q.k[i];
        DB[j + 6] = min(1, Q.a[i] * 3) * min(1, Q.t[i] * 1.6) * A;
        DB[j + 7] = Q.a[i];
      }
      // hot things shine
      for (const b of w.big) {
        if (b.k !== "planet") continue;
        const T = b.you ? max(you.Tm || 0, you.Ti * 0.55) : b.Ti;
        if (T > 850) {
          const c = heat(T);
          glow(
            b.x,
            b.y,
            zr(b),
            b.r * (2.2 + 1.3 * ss(1200, 4000, T)),
            c,
            0.34 * ss(850, 2600, T) * A,
            9,
          );
        }
      }
      for (let i = flashes.length; i--; ) {
        const f = flashes[i],
          a = (T0 - f.t) / f.life;
        if (a > 1) {
          flashes.splice(i, 1);
          continue;
        }
        glow(
          f.x,
          f.y,
          -sheet(f.x, f.y).z + 6,
          f.s * (1.2 + 1.6 * sqrt(a)) * 2,
          heat(f.T * exp(-1.1 * a)),
          (1 - a) ** 2 * 1.2,
          14,
        );
      }
      const seen = max(1900, 1700 * cam.s);
      for (const s of w.big)
        if (s.k === "star" && hypot(s.x - cam.x, s.y - cam.y) < seen)
          glow(s.x, s.y, zr(s), s.r * 7, warm(C.starT(s.m)), 0.15 * A, 16);
      // light from beyond the edge: the nearest systems, in their own colours
      if (A > 0.5 && cam.tv < 0.5)
        for (const [id, q] of w.cells) {
          if (w.spent[id]) continue;
          const cw = M[3] * q.x + M[7] * q.y + M[15],
            nx = (M[0] * q.x + M[12]) / cw,
            ny = (M[5] * q.y + M[13]) / cw,
            o = max(abs(nx), abs(ny));
          if (cw > 0 && o < 1.02) continue;
          const f = (cw > 0 ? 1 : -1) / o,
            d = hypot(q.x - you.x, q.y - you.y),
            a = ss(2300, 900, d) * (cw > 0 ? ss(1.02, 1.35, o) : 1);
          if (a < 0.03) continue;
          const e = pick(((1 + nx * f) * W) / 2, ((1 - ny * f) * H) / 2),
            st = w.big.find((b) => b.cell === id && b.k === "star"),
            c =
              q.u >= 0.84
                ? [1, 0.36, 0.14]
                : q.u >= 0.66
                  ? [1, 0.16, 0.3]
                  : warm(C.starT(st ? st.m : 40)).map((v) => v ** 1.6);
          glow(e.x, e.y, 0, (64 + 70 * a) * cam.s, c, 0.62 * a, 12);
        }
      if (you.nova)
        glow(
          you.x,
          you.y,
          zr(you),
          you.r * (6 + 14 * you.nova),
          heat(14000),
          0.7 * you.nova,
          10,
        );

      /* the GPU part */
      gl.viewport(0, 0, cv.width, cv.height);
      gl.clearColor(0.0137, 0.0392, 0.0706, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      const K = [F / (W / 2), F / (H / 2)],
        R2 = [cv.width / 2, cv.height / 2];
      const wf = new Float32Array(NB * 4);
      wells.forEach((q, i) => wf.set([q.x, q.y, q.mu, q.R], i * 4));
      const D = w.dents.filter((d) => d.k > 0.01).slice(0, 4),
        df = new Float32Array(16);
      D.forEach((d, i) =>
        df.set([d.x, d.y, (d.k * sqrt(2 * d.V2)) / c1, sqrt(d.e2)], i * 4),
      );
      const reach = D.length ? sqrt(D[0].L2) : 440;
      while (rip.length && T0 - rip[0].t > 2.4) rip.shift();
      const rf = new Float32Array(24);
      rip.forEach((q, i) =>
        rf.set(
          [
            q.x,
            q.y,
            c1 * 0.8 * (T0 - q.t),
            q.A * exp(-2.1 * (T0 - q.t)) * (reduce ? 0.3 : 1),
          ],
          i * 4,
        ),
      );
      const g = w.gw;
      const use = (k) => {
        const p = X[k];
        gl.useProgram(p.p);
        const u = p.u;
        u.uM && gl.uniformMatrix4fv(u.uM, false, M);
        if (u.uW) {
          gl.uniform4fv(u.uW, wf);
          gl.uniform1i(u.uNW, wells.length);
          gl.uniform4fv(u.uD, df);
          gl.uniform1i(u.uND, D.length);
          gl.uniform4fv(u.uR, rf);
          gl.uniform1i(u.uNR, rip.length);
          gl.uniform4f(
            u.uG,
            g ? g.x : 0,
            g ? g.y : 0,
            g ? min(26, g.A * 13) : 0,
            g ? g.ph : 0,
          );
          gl.uniform1f(u.uGk, g ? (-2 * g.om) / c1 : 0);
          gl.uniform3f(u.uL, bubble, reach, DEEP);
        }
        u.uK && gl.uniform2f(u.uK, K[0], K[1]);
        u.uRes && gl.uniform2f(u.uRes, R2[0], R2[1]);
        u.uTime && gl.uniform1f(u.uTime, T0 % 1000);
        return u;
      };
      let u = use("sky");
      gl.uniform4f(u.uV, cam.x / 5200, cam.y / 5200, W, H);
      gl.uniform1f(u.uPx, 1.5 * dpr);
      const hs = new Float32Array(9);
      holes.slice(0, 3).forEach((h, i) => {
        const q = M,
          x = h.b.x,
          y = h.b.y,
          z = h.z,
          cw = q[3] * x + q[7] * y + q[11] * z + q[15];
        if (cw > 0)
          hs.set(
            [
              (q[0] * x + q[12]) / cw,
              (q[5] * y + q[9] * z + q[13]) / cw,
              (h.R * 1.5 * K[1]) / cw,
            ],
            i * 3,
          );
      });
      gl.uniform3fv(u.uH, hs);
      gl.bindVertexArray(va.sky);
      gl.drawArrays(gl.POINTS, 0, 520);
      if (A > 0.01) {
        u = use("sheet");
        const bw = W * cam.s * mix(1.35, 3.2, cam.tv) + 260,
          bh = ((H * cam.s) / sin(cam.el)) * mix(1.42, 1.25, cam.tv) + 260;
        gl.uniform4f(
          u.uBox,
          cam.x,
          cam.y - bh * mix(0.06, 0.1, cam.tv),
          bw,
          bh,
        );
        gl.uniform1f(u.uE, 52);
        gl.uniform1f(u.uA, A * mix(1, 0.8, cam.tv));
        gl.uniform1f(u.uPx, dpr > 1.4 ? 1.35 : 1.05);
        gl.uniform2f(u.uC, cam.x, cam.y);
        gl.uniform1f(u.uFar, max(W, H) * cam.s * 0.92);
        const hz = new Float32Array(16);
        let i = 0;
        for (const b of w.big)
          if (b.k === "star" && !b.you && i < 4) {
            const mate = b.pin && b.pin.mate;
            if (!mate)
              hz.set(
                [b.x, b.y, C.starHz(b.m), you.k === "planet" ? 1 : 0.3],
                i++ * 4,
              );
          }
        gl.uniform4fv(u.uHZ, hz);
        gl.bindVertexArray(va.sheet);
        gl.drawElements(gl.TRIANGLES, va.n.sheet, gl.UNSIGNED_SHORT, 0);
      }
      const lines = (a, b) => {
        if (b <= a) return;
        use("line");
        gl.bindVertexArray(va.line);
        gl.bindBuffer(gl.ARRAY_BUFFER, bufs.line);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, LB, a * 12, (b - a) * 12);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, b - a);
      };
      lines(0, L1);
      if (n) {
        u = use("dust");
        gl.uniform2f(u.uV, cam.vx * 0.85, cam.vy * 0.85);
        gl.uniform1f(u.uT, 0.085);
        gl.uniform1f(u.uCc, c1);
        gl.uniform1f(u.uCe, cos(cam.el));
        gl.uniform1f(u.uPx, dpr * (small() ? 1 : 1.05));
        gl.uniform1f(u.uTv, cam.tv * 40 * cam.s);
        gl.bindVertexArray(va.dust);
        gl.bindBuffer(gl.ARRAY_BUFFER, bufs.dust);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, DB, 0, n * 8);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
      }
      if (GN) {
        use("glow");
        gl.bindVertexArray(va.glow);
        gl.bindBuffer(gl.ARRAY_BUFFER, bufs.glow);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, GB, 0, GN * 8);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, GN);
      }
      for (const h of holes) {
        u = use("hole");
        gl.uniform3f(u.uC, h.b.x, h.b.y, h.z);
        gl.uniform1f(
          u.uRad,
          h.R *
            (th && hypot(h.b.x - w.th.x, h.b.y - w.th.y) < 4
              ? exp(6 * th * th)
              : 1),
        );
        gl.uniform1f(u.uGlow, A * (h.b.you ? 1 : 0.8));
        gl.uniform1f(u.uPxr, 1 / max(4, h.R / cam.s));
        gl.bindVertexArray(va.hole);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      if (A > 0.01)
        for (const s of w.big)
          if (s.k === "star" && hypot(s.x - cam.x, s.y - cam.y) < seen) {
            u = use("star");
            gl.uniform3f(u.uC, s.x, s.y, zr(s));
            gl.uniform1f(
              u.uRad,
              s.r * (s.you && you.nova ? max(0.35, 1 - you.nova * 0.6) : 1),
            );
            gl.uniform1f(
              u.uTemp,
              C.starT(s.m) * (s.you && you.nova ? 1 + 3 * you.nova : 1),
            );
            gl.uniform1f(u.uSeed, (s.m * 7.13) % 6);
            gl.uniform1f(u.uKick, s.you ? 0.25 : 0);
            gl.bindVertexArray(va.star);
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
          }
      // worlds
      if (A > 0.01) {
        u = use("dome");
        gl.enable(gl.CULL_FACE);
        gl.frontFace(gl.CW);
        gl.uniform3f(u.uEye, 0, cos(cam.el), sin(cam.el));
        gl.uniform1f(u.uFade, A);
        const suns = w.big.filter((b) => b.k === "star");
        const world = (b, mesh, o = {}) => {
          const z = o.z ?? zr(b),
            r = b.r;
          let sx = 0,
            sy = 0,
            l = 0,
            sc = [0.5, 0.6, 0.75],
            bf = 0;
          for (const s of suns) {
            if (s === b) continue;
            const dx = s.x - b.x,
              dy = s.y - b.y,
              d = hypot(dx, dy) || 1,
              f = (C.starHz(s.m) / d) ** 2;
            if (f > bf) {
              bf = f;
              sx = dx / d;
              sy = dy / d;
              l = cl(sqrt(f), 0.12, 1.5);
              const h = heat(C.starT(s.m)),
                k = max(...h);
              sc = h.map((v) => (v / k) * l);
            }
          }
          const q = 1 / hypot(sx, sy, 0.42);
          gl.uniform3f(u.uC, b.x + (b.ox || 0), b.y + (b.oy || 0), z);
          gl.uniform1f(u.uRad, r);
          gl.uniform4f(u.uQ, cos(b.a), sin(b.a), cos(0.41), sin(0.41));
          const S = b.S || zero;
          gl.uniform3f(u.uS, S[0], S[1], S[2]);
          gl.uniform2f(
            u.uO,
            (b.p3 || 0) * cos(b.ax3 || 0),
            (b.p3 || 0) * sin(b.ax3 || 0),
          );
          gl.uniform3fv(u.uSc, o.sc || [1, 1, 1]);
          gl.uniform1f(u.uT0, o.T || 0);
          gl.uniform3f(u.uSun, sx * q, sy * q, 0.42 * q);
          gl.uniform3fv(u.uSunC, bf ? sc : [0.35, 0.42, 0.52]);
          gl.uniform3fv(u.uHue, o.hue || [1, 1, 1]);
          gl.uniform1f(u.uEdge, (o.e || 1.1) * (dpr > 1.4 ? 1.15 : 0.95));
          gl.uniform1f(u.uGas, ss(6, cfg.GIANT + 1, b.m));
          gl.uniform1f(u.uClk, ss(0.2, 0.85, b.rate ? b.rate : 1));
          gl.uniform1f(u.uLand, b.you ? 1 : 0);
          gl.uniform1f(u.uLat, b.you && r / cam.s < 46 ? 1 : 0);
          gl.bindVertexArray(va[mesh]);
          gl.cullFace(gl.FRONT);
          gl.uniform1f(u.uBack, 1);
          gl.drawArrays(gl.TRIANGLES, 0, va.n[mesh]);
          gl.cullFace(gl.BACK);
          gl.uniform1f(u.uBack, 0);
          gl.drawArrays(gl.TRIANGLES, 0, va.n[mesh]);
        };
        const far = 1300 * cam.s;
        for (const o of w.rocks)
          if (abs(o.x - cam.x) < far && abs(o.y - cam.y) < far)
            world(o, "d1", {
              z: -sheet(o.x, o.y).z + o.r * 0.6,
              sc: o.sh,
              T: max(200, o.Ti),
              hue: o.ice ? [0.8, 1.05, 1.3] : [1, 0.95, 0.88],
              e: 0.9,
            });
        for (const b of w.big)
          if (
            b.k === "planet" &&
            !b.you &&
            abs(b.x - cam.x) < far &&
            abs(b.y - cam.y) < far
          )
            world(b, b.r / cam.s > 19 ? "d3" : b.r / cam.s > 9 ? "d2" : "d1", {
              T: max(200, b.Ti),
              hue: HUES[b.hue || 0],
            });
        if (you.k === "planet") {
          for (let f = 0; f < C.GEO.N; f++) {
            TB[f * 2] = you.T[f];
            TB[f * 2 + 1] = you.L[f] * 2 + (C.isLand(f) ? 1 : 0) + 0.25;
          }
          gl.bindTexture(gl.TEXTURE_2D, tex);
          gl.texSubImage2D(
            gl.TEXTURE_2D,
            0,
            0,
            0,
            C.GEO.N,
            1,
            gl.RG,
            gl.FLOAT,
            TB,
          );
          world(you, "you", { e: 1.25 });
        }
        gl.disable(gl.CULL_FACE);
      }
      lines(L1, LN);
      if (white > 0.01) {
        white *= exp(-dt * 3.2);
        GN = 0;
        glow(
          cam.x,
          cam.y,
          0,
          max(W, H) * cam.s * 1.6,
          [0.85, 0.93, 1],
          white * (reduce ? 0.25 : 0.8),
          1.2,
        );
        use("glow");
        gl.bindVertexArray(va.glow);
        gl.bindBuffer(gl.ARRAY_BUFFER, bufs.glow);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, GB, 0, 8);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 1);
      }
      gl.bindVertexArray(null);
    }
    const small = () => min(W, H) < 520;

    /* ---- your own voice, the readout, the panel ---- */
    function hum() {
      const s = host,
        x = s ? you.x - s.x : 0,
        y = s ? you.y - s.y : 0,
        r = hypot(x, y) || 1,
        om = s
          ? abs(x * (you.vy - s.vy) - y * (you.vx - s.vx)) / (r * r)
          : hypot(you.vx, you.vy) / 420,
        hz = s ? sqrt(s.gm / (s.k === "star" ? C.starHz(s.m) : 250) ** 3) : 0.7,
        on = w.mode === "play" && w.dents.some((d) => !d.free);
      au.voice(cl((au.ROOT * om) / hz, 73, 590), on ? 0.055 : 0);
      const g = w.gw;
      au.wave(
        g ? ((2 * abs(g.om)) / TAU) * 58 : 60,
        g && w.mode === "play" ? min(0.16, 0.012 + g.A * 0.05) : 0,
      );
      au.warmth(
        w.mode !== "play"
          ? 0
          : you.k === "star"
            ? 0.055
            : you.k === "hole"
              ? 0.05
              : 0,
        you.k === "hole" ? 55 : 73.4,
      );
    }
    const out = Object.fromEntries(
        [...root.querySelectorAll("[data-r]")].map((b) => [b.dataset.r, b]),
      ),
      name = out.m.previousSibling;
    let uiT = 0;
    function readout(now) {
      if (now - uiT < 120) return;
      uiT = now;
      const m = you.m,
        T =
          you.k === "star"
            ? C.starT(m)
            : you.k === "hole"
              ? 0
              : you.Tm || you.Ti;
      out.t.previousSibling.textContent =
        you.k === "hole" ? "horizon" : "surface";
      name.textContent =
        you.k === "star"
          ? "star"
          : you.k === "hole"
            ? "black hole"
            : m >= cfg.GIANT
              ? "gas giant"
              : "planet";
      out.m.textContent = m < 10 ? m.toFixed(2) : m.toFixed(1);
      out.t.textContent =
        you.k === "hole" ? ((62 * 60) / m).toFixed(0) + " nK" : round(T) + " K";
      out.c.textContent = "× " + (you.rate || 1).toFixed(3);
      if (said && now > said) {
        $(".cz-say").classList.remove("on");
        said = 0;
      }
      if (!touched) {
        if (w.t > 0.8 && !said)
          say(
            "Press anywhere. Space bends, and you fall toward your finger.",
            0,
          );
      } else if (said === Infinity) {
        $(".cz-say").classList.remove("on");
        said = 0;
      }
      if (
        hinted &&
        !cam.used &&
        !said &&
        w.t > 34 &&
        w.mode === "play" &&
        !cam.told
      ) {
        cam.told = true;
        say("The arrow at the top draws time as height.", 5200);
      }
      if (
        touched &&
        lifted &&
        !hinted &&
        w.mode === "play" &&
        (hintT = hintT || now) &&
        now - hintT > 1600
      ) {
        hinted = true;
        say("Let go as you pass your finger, and you keep the speed.", 5200);
      }
    }
    let hinted = false,
      hintT = 0;
    const panel = $(".cz-panel"),
      btn = (k) => $(`[data-b=${k}]`),
      DEF = { ...cfg };
    const TUNE = [
      ["G", "Gravity", 0.4, 2, 0.05, 1],
      ["C", "Speed of light", 0.45, 4, 0.05, 1],
      ["PRESS", "Strength of your finger", 0.4, 2, 0.05, 1],
      ["DRAG", "Grip of your finger", 0, 4, 0.1, 1],
      ["TIME", "Speed of time", 0.3, 2, 0.05, 1],
      ["WORLDS", "Worlds per star", 0.3, 2, 0.1],
      ["ROCKS", "Asteroids", 0, 4, 0.2],
      ["LIFE", "Spread of life", 0, 6, 0.2],
      ["BURN", "Lifetime of stars", 0.3, 3, 0.1, 1],
      ["HAWK", "Evaporation", 0.2, 4, 0.1, 1],
    ];
    function drawTune() {
      panel.innerHTML =
        `<header><h2>Change the physics</h2><button class="cz-close" aria-label="Close">×</button></header>` +
        TUNE.map(
          ([k, n, a, b, s, rel]) =>
            `<label for="cz-${k}">${n}<output>× ${(cfg[k] / (rel ? DEF[k] : 1)).toFixed(2)}</output><input id="cz-${k}" data-k="${k}" type="range" min="${a}" max="${b}" step="${s}" value="${cfg[k] / (rel ? DEF[k] : 1)}"></label>`,
        ).join("") +
        `<div class="cz-act"><button data-a="reset">Back to normal</button><button data-a="copy">Copy settings</button><button data-a="again">Start over</button><button data-a="far">New sky</button></div>`;
    }
    const openTune = (v) => {
        panel.hidden = !v;
        btn("tune").setAttribute("aria-expanded", v);
        if (v) {
          drawTune();
          panel.querySelector(".cz-close").focus({ preventScroll: true });
        }
      },
      closeTune = () => {
        if (!panel.hidden) openTune(false);
      };
    panel.addEventListener("input", (e) => {
      const k = e.target.dataset.k;
      if (!k) return;
      const t = TUNE.find((t) => t[0] === k);
      cfg[k] = e.target.value * (t[5] ? DEF[k] : 1);
      e.target.parentNode.querySelector("output").textContent =
        "× " + (+e.target.value).toFixed(2);
      for (const b of w.big) sim._.size(b);
    });
    panel.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      if (b.classList.contains("cz-close")) {
        openTune(false);
        btn("tune").focus();
        return;
      }
      const a = b.dataset.a;
      if (a === "reset") {
        for (const [k] of TUNE) cfg[k] = DEF[k];
        for (const q of w.big) sim._.size(q);
        drawTune();
      }
      if (a === "again" || a === "far") {
        if (a === "far") w.aeon = 1;
        w.space = { G: 1, C: 1, H: 1, id: 0 };
        sim.begin(1);
        cam.first = true;
        strings.clear();
        openTune(false);
        cv.focus({ preventScroll: true });
      }
      if (a === "copy") {
        const s = JSON.stringify(
          Object.fromEntries(TUNE.map(([k]) => [k, +(+cfg[k]).toPrecision(5)])),
        );
        const ok = () => {
            b.textContent = "Copied";
            setTimeout(() => (b.textContent = "Copy settings"), 1600);
          },
          no = () => {
            b.textContent = s;
            b.style.userSelect = "text";
          };
        navigator.clipboard
          ? navigator.clipboard.writeText(s).then(ok, no)
          : no();
      }
    });
    addEventListener("keydown", esc);
    function esc(e) {
      if (e.code === "Escape" && !panel.hidden) {
        openTune(false);
        btn("tune").focus();
      }
    }
    function press(k) {
      if (k === "time") {
        cam.used = true;
        cam.want = cam.want ? 0 : 1;
        btn("time").setAttribute("aria-pressed", !!cam.want);
      }
      if (k === "sound") {
        au.on = !au.on;
        au.wake();
        btn("sound").setAttribute("aria-pressed", au.on);
        btn("sound").querySelector(".w").style.display = au.on ? "" : "none";
      }
      if (k === "tune") openTune(panel.hidden);
    }
    $(".cz-bar").addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (b) press(b.dataset.b);
    });
    if (opt.sound === false) btn("sound").setAttribute("aria-pressed", "false");

    /* ---- the clock ---- */
    let raf = 0,
      last = 0,
      run = true,
      slow = 0,
      cnt = 0;
    function turn(dt) {
      T0 += dt;
      let h = dt;
      if (stop > 0) {
        stop -= dt;
        h *= 0.08;
      }
      bubble = cfg.BUBBLE;
      for (const e of sim.step(h, { dents: dents(), scale: cam.s })) {
        hear(e);
        opt.onEvent && opt.onEvent(e);
      }
      follow(dt);
      choose();
      matrix();
      paint(dt);
      hum();
    }
    function frame(now) {
      if (!run) return;
      raf = requestAnimationFrame(frame);
      const dt = cl((now - last) / 1000, 0, 0.05);
      last = now;
      turn(dt);
      readout(now);
      slow = mix(slow, dt, 0.05);
      if (++cnt > 90) {
        if (slow > 0.024 && qual > 0.55) {
          qual *= 0.84;
          size();
          cnt = 0;
        } else if (slow < 0.0175 && qual < 1 && cnt > 900) {
          qual = min(1, qual * 1.1);
          size();
          cnt = 0;
        }
      }
    }
    const pause = () => {
        run = false;
        cancelAnimationFrame(raf);
        au.hush();
      },
      resume = () => {
        if (run && raf) return;
        run = true;
        last = performance.now();
        raf = requestAnimationFrame(frame);
      },
      vis = () => (document.hidden ? pause() : resume());
    document.addEventListener("visibilitychange", vis);
    follow(0);
    choose();
    matrix();
    last = performance.now();
    raf = requestAnimationFrame(frame);
    return {
      sim,
      el: root,
      cam,
      pause,
      resume,
      sound: au,
      time: (v) => {
        if (!!cam.want !== !!v) press("time");
      },
      _: {
        turn,
        strings,
        get frames() {
          return cnt;
        },
        get quality() {
          return qual;
        },
        pick,
      },
      destroy() {
        pause();
        document.removeEventListener("visibilitychange", vis);
        removeEventListener("keydown", kd);
        removeEventListener("keydown", esc);
        removeEventListener("keyup", ku);
        removeEventListener("blur", blur);
        ro.disconnect();
        au.end();
        const x = gl.getExtension("WEBGL_lose_context");
        x && x.loseContext();
        root.remove();
      },
    };
  }
  return { mount, sound };
})();
