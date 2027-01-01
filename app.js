{
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const byId = rows => new Map(rows.map(r => [r.id, r]));
// MITRE keeps Android and iOS in one Mobile matrix. The map shows each on its own.
const VIEW = {e: {x: 'e', n: 'Enterprise'}, a: {x: 'm', os: 'Android', n: 'Android'}, o: {x: 'm', os: 'iOS', n: 'iOS'}, i: {x: 'i', n: 'ICS'}};
let matrix = 'e';
const runs = s => !VIEW[matrix].os || !s.p || s.p.includes(VIEW[matrix].os);
const sees = (t, m = matrix) => t.x === VIEW[m].x && (!VIEW[m].os || t.p.includes(VIEW[m].os));
const tech = byId(TECHNIQUES), soft = byId(SOFTWARE), group = byId(GROUPS), camp = byId(CAMPAIGNS), extra = byId(EXTRA), defence = byId(DEFENCES);
const find = id => tech.get(id) || soft.get(id) || group.get(id) || camp.get(id) || defence.get(id) || extra.get(id);
const small = matchMedia('(max-width:760px)');
// Few groups are recorded for Mobile and ICS, so there a tower counts everything recorded using the technique
const uses = t => t.x === 'e' ? t.g.length : t.g.length + t.c.length + kitOf(t).length;
const kitOf = t => t.w.filter(i => runs(soft.get(i)));

// ---------- 3D scene ----------
// Columns are tactics in MITRE's order. The most used techniques stand at the back,
// so tall towers never hide short ones.
// Wide frames get two towers side by side per tactic, tall frames get one.
let tacs = [], cells = [], max = 1;
function build(m) {
  matrix = m; cells = [];
  const mine = TECHNIQUES.filter(t => sees(t)).sort((a, b) => uses(b) - uses(a)); max = uses(mine[0]);
  tacs = TACTICS.filter(k => mine.some(t => t.t.includes(k.k)));
  tacs.forEach(tac => mine.filter(t => t.t.includes(tac.k)).forEach((t, i) => cells.push({t, tac, i, x: 0, z: 0, hx: 0, hz: 0, h: 0, y: 0, lean: 0, to: 0})));
}
build('e');
const height = n => .12 + n / max * 14;
const bin = n => { const f = n / max, [a, b, c] = matrix === 'e' ? [.036, .115, .31] : [.12, .3, .55]; return !n ? 'off' : f < a ? 'h1' : f < b ? 'h2' : f < c ? 'h3' : 'h4'; };
let lit = null, chosen = null, focus = null, platform = '', play = null, gl = null;
// The row (tactic) that is lifted up and shown as a list, if any
let line = null, lastLine = '';
const lineId = tac => `row-${matrix}-${tacs.indexOf(tac)}`;
const shown = t => (!lit || lit.has(t.id)) && (!platform || t.p.includes(platform));

function startScene() {
  const canvas = $('c'), renderer = new THREE.WebGLRenderer({canvas, antialias: true});
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(35, 1, 1, 700);
  const orbit = new THREE.OrbitControls(cam, canvas);
  Object.assign(orbit, {enableDamping: true, dampingFactor: .12, maxPolarAngle: 1.45, minDistance: 8, maxDistance: 170});
  const arcs = new THREE.Group(); scene.add(arcs);
  // ----- The hologram: everything glows by itself, so there are no lights or shadows -----
  const clock = {value: 0}, px = {value: 1}, add = {transparent: true, depthWrite: false, blending: THREE.AdditiveBlending};
  const shader = (vertexShader, fragmentShader, more = {}, uniforms = {}) => new THREE.ShaderMaterial({vertexShader, fragmentShader, uniforms: {t: clock, px, ...uniforms}, ...more});
  const put = (o, order) => { o.renderOrder = order; o.frustumCulled = false; scene.add(o); return o; };
  const rnd = (a, b) => a + Math.random() * (b - a);
  const scatter = (n, at) => { const g = new THREE.BufferGeometry(), a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set(at(i), i * 3); g.setAttribute('position', new THREE.BufferAttribute(a, 3)); return g; };

  // Deep space: a dark sky with two faint clouds, and stars that twinkle
  const sky = new THREE.Group(); scene.add(sky);
  const quad = (fragmentShader, uniforms, more) => { const q = new THREE.Scene(); q.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader, uniforms, depthTest: false, depthWrite: false, ...more}))); return q; };
  const flat = new THREE.Camera(), run = (q, to) => { renderer.setRenderTarget(to); renderer.render(q, flat); renderer.setRenderTarget(null); };
  // The sky is painted once into a picture, so its clouds cost nothing while the map moves
  const night = new THREE.WebGLRenderTarget(2048, 1024, {depthBuffer: false});
  run(quad(`varying vec2 u;
    float h(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
    float n(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}
    float fb(vec3 p){float a=.5,s=0.;for(int i=0;i<6;i++){s+=a*n(p);p=p*2.03+7.1;a*=.5;}return s;}
    void main(){float a=(u.x-.5)*6.28318,b=(u.y-.5)*3.14159;vec3 d=vec3(cos(b)*sin(a),sin(b),-cos(b)*cos(a));
    vec3 q=d*2.3+vec3(fb(d*2.),fb(d*2.+4.),fb(d*2.+9.))*1.5;float m=fb(q),k=fb(q*2.1+3.),band=exp(-3.2*pow(d.y+.34+d.x*.3,2.));
    float cloud=smoothstep(.42,.85,m)*band,warm=smoothstep(.35,.9,d.x*.8+.45*k)*band;
    vec3 c=vec3(.006,.012,.028)+vec3(.02,.17,.34)*cloud*1.7+vec3(.03,.42,.56)*pow(cloud,2.5)*.8+vec3(.55,.17,.03)*warm*smoothstep(.45,.9,k+.15*m)*.75;
    c*=.55+.6*smoothstep(.3,.65,k);gl_FragColor=vec4(c,1.);}`, {}), night);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(500, 24, 16), shader('varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    'uniform sampler2D map;varying vec3 d;void main(){vec3 n=normalize(d);gl_FragColor=vec4(texture2D(map,vec2(atan(n.x,-n.z)/6.28318+.5,asin(n.y)/3.14159+.5)).rgb,1.);}', {side: THREE.BackSide, depthWrite: false, depthTest: false}, {map: {value: night.texture}}));
  dome.renderOrder = -10; sky.add(dome);
  const stars = new THREE.Points(scatter(900, () => { const a = rnd(0, 6.283), y = rnd(-.5, 1), k = Math.sqrt(1 - y * y); return [Math.cos(a) * k * 420, y * 420, Math.sin(a) * k * 420]; }),
    shader('uniform float t,px;varying float b;void main(){float k=fract(sin(dot(position.xy,vec2(12.9,78.2)))*437.5);b=(.25+.75*k*k)*(.75+.25*sin(t*(.6+k*2.)+k*40.));gl_PointSize=px*(1.+2.2*k*k*k);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      'varying float b;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(vec3(.75,.9,1.)*b*smoothstep(.5,.1,d),1.);}', {...add, depthTest: false}));
  stars.renderOrder = -9; stars.frustumCulled = false; sky.add(stars);

  const COUNT = 400;
  // A six-sided crystal. 'rim' measures the distance to each real edge, 'part' says which ring a corner belongs to.
  function gem() {
    const pos = [], rim = [], part = [], ring = (i, y) => [Math.cos(i * Math.PI / 3) * .6, y, Math.sin(i * Math.PI / 3) * .46], tri = (a, b, c, ka, kb, kc, ra, rb, rc) => { pos.push(...a, ...b, ...c); part.push(ka, kb, kc); rim.push(...ra, ...rb, ...rc); };
    for (let i = 0; i < 6; i++) {
      const a = ring(i, 0), b = ring(i + 1, 0), c = ring(i + 1, .9), d = ring(i, .9), tip = [.08, 1, 0], foot = [0, 0, 0];
      tri(a, c, b, 1, 2, 1, [0, 0, 1], [1, 1, 0], [1, 0, 1].map((v, k) => k === 2 ? 1 : v)); tri(a, d, c, 1, 2, 2, [0, 0, 1], [0, 1, 1], [1, 1, 1]);
      tri(d, tip, c, 2, 3, 2, [1, 0, 0], [0, 1, 0], [0, 0, 1]); tri(a, b, foot, 1, 1, 0, [1, 0, 0], [0, 1, 0], [0, 0, 1]);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('rim', new THREE.Float32BufferAttribute(rim, 3)); g.setAttribute('part', new THREE.Float32BufferAttribute(part, 1)); g.computeVertexNormals(); return g;
  }
  const body = gem();
  const level = new THREE.InstancedBufferAttribute(new Float32Array(COUNT), 1); body.setAttribute('level', level);
  const leans = new THREE.InstancedBufferAttribute(new Float32Array(COUNT), 1); body.setAttribute('lean', leans);
  const gemV = `attribute float level,part,lean;attribute vec3 rim;varying vec3 c,e,w,rm,ax,ad;varying float l,y,ph,H;
    void main(){H=instanceMatrix[1][1];float tip=min(1.15,H*.5),foot=min(1.1,H*.4);float v=part<.5?0.:part<1.5?foot:part<2.5?H-tip:H;y=v/H;l=level;c=instanceColor;rm=rim;ax=instanceMatrix[3].xyz;ph=instanceMatrix[3].x*1.7+instanceMatrix[3].z;
    float sn=sin(lean*1.5708),cs=cos(lean*1.5708);ad=vec3(sn,cs,0.);vec4 q=vec4(instanceMatrix[3].xyz+vec3(position.x*cs+v*sn,v*cs-position.x*sn,position.z),1.);q=modelMatrix*q;w=q.xyz;e=cameraPosition-w;gl_Position=projectionMatrix*viewMatrix*q;}`;
  const gemF = `uniform float t,px;varying vec3 c,e,w,rm,ax,ad;varying float l,y,ph,H;
    void main(){vec3 n=normalize(cross(dFdx(w),dFdy(w))),v=normalize(e);vec3 k=rm/max(fwidth(rm),vec3(1e-4));float edge=1.-smoothstep(.5*px,1.6*px,min(k.x,min(k.y,k.z)));
    float fr=pow(1.-abs(dot(n,v)),1.6),h=y*H,hot=smoothstep(.3,.75,l);
    float facet=pow(max(0.,dot(reflect(-v,n),normalize(vec3(-.4,.55,.75)))),6.);
    float vein=pow(.5+.5*sin(h*2.1+w.x*5.+w.z*4.+sin(h*.9+t*.8+ph)*2.),5.);
    vec3 o=c*(.1+.26*y+.45*fr)+c*vein*(.16+.5*hot)+(c*.75+.25)*facet*.45;
    float b=fract(h*.085-t*.22+ph*.13);o+=(c+.15)*(.2+.8*hot)*smoothstep(.84,.97,b)*smoothstep(1.,.97,b)*step(.04,l);
    float away=abs(dot(normalize(cross(v,ad)),w-ax)),core=exp(-away*away*26.)*smoothstep(0.,.12,y)*smoothstep(1.,.82,y);
    float melt=.6+.4*sin(h*3.4-t*2.6+ph+sin(h*1.3+t)*1.6);o+=(c*.6+vec3(.22,.17,.1)*hot)*core*melt*(.25+.6*smoothstep(.06,.5,l));
    o+=vec3(1.,.82,.6)*hot*pow(y,5.)*.7;o+=(c*.8+.25)*edge*(.5+.5*y);o*=1.+hot*.25*sin(t*2.2+ph);
    float a=mix(.68,.95,max(edge,facet));gl_FragColor=vec4(o,a);}`;
  // Dark see-through faces, bright edges, and energy that climbs the busiest ones
  const mesh = put(new THREE.InstancedMesh(body, shader(gemV, gemF, {transparent: true, side: THREE.DoubleSide, extensions: {derivatives: true}}), COUNT), 3);
  mesh.setColorAt(0, new THREE.Color());

  // Loose crystals drifting around the map, and a lens flare on the brightest towers
  const shards = new THREE.Group(); scene.add(shards);
  for (let i = 0; i < 46; i++) {
    const a = rnd(2.7, 6.7), R = rnd(33, 56), g = new THREE.OctahedronGeometry(rnd(.25, .95)); g.scale(.55, 1.5, .55);
    const m = new THREE.Mesh(g, shader('varying vec3 w,e;void main(){vec4 q=modelMatrix*vec4(position,1.);w=q.xyz;e=cameraPosition-w;gl_Position=projectionMatrix*viewMatrix*q;}', 'uniform vec3 k;varying vec3 w,e;void main(){vec3 n=normalize(cross(dFdx(w),dFdy(w)));gl_FragColor=vec4(k*(.12+.8*pow(1.-abs(dot(n,normalize(e))),2.)+.3*max(0.,n.y)),.9);}', {transparent: true, extensions: {derivatives: true}}, {k: {value: new THREE.Color(i % 6 ? 0x2a9dff : 0xff7a22)}}));
    m.position.set(Math.cos(a) * R, rnd(-16, 24), 10 + Math.sin(a) * R); m.rotation.set(rnd(0, 3), rnd(0, 3), rnd(0, 3)); m.spin = rnd(-.25, .25); m.renderOrder = 2; shards.add(m);
  }
  const fc = document.createElement('canvas'); fc.width = 512; fc.height = 64;
  { const g = fc.getContext('2d'), d = g.createImageData(512, 64); for (let y = 0; y < 64; y++) for (let x = 0; x < 512; x++) { const u = Math.abs(x - 256) / 256, v = Math.abs(y - 32) / 32, a = Math.pow(1 - u, 3) * Math.exp(-v * v * 90) + Math.exp(-(u * u * 1400 + v * v * 22)) * (1 - v), i = (y * 512 + x) * 4; d.data[i] = 255; d.data[i + 1] = 205; d.data[i + 2] = 150; d.data[i + 3] = Math.min(255, a * 230); } g.putImageData(d, 0, 0); }
  const flares = [0, 1, 2].map(i => { const f = put(new THREE.Sprite(new THREE.SpriteMaterial({...add, map: new THREE.CanvasTexture(fc), depthTest: false})), 9); f.scale.set(i ? 9 : 17, i ? 1.6 : 2.6, 1); return f; });

  // A glow over every tower top, larger where the tower is busier
  const glowG = scatter(COUNT, () => [0, 0, 0]); glowG.setAttribute('tint', new THREE.BufferAttribute(new Float32Array(COUNT * 3), 3)); glowG.setAttribute('level', new THREE.BufferAttribute(level.array, 1));
  put(new THREE.Points(glowG, shader('attribute vec3 tint;attribute float level;uniform float t,px,tall;varying vec3 c;void main(){vec4 q=modelViewMatrix*vec4(position,1.);float hot=smoothstep(.3,.75,level);c=tint*(.05+.17*level)*(1.+hot*.35*sin(t*2.2+position.x*1.7+position.z));gl_PointSize=min(260.,tall*(2.2+5.5*level)/-q.z);gl_Position=projectionMatrix*q;gl_Position.z-=.02*gl_Position.w;}',
    'varying vec3 c;void main(){float d=length(gl_PointCoord-.5)*2.;float a=max(0.,1.-d);gl_FragColor=vec4(c*a*a*(1.+2.*a*a),1.);}', add, {tall: {value: 900}})), 5);
  const halo = scene.children[scene.children.length - 1];

  // Drifting dust, and soft shafts of light over the tallest towers
  const area = () => [rnd(-34, 34), rnd(0, 40), rnd(-22, 42)];
  put(new THREE.Points(scatter(520, area), shader('uniform float t,px;varying float a;void main(){vec3 p=position;float k=fract(sin(dot(p.xz,vec2(12.9,78.2)))*437.5);p.y=mod(p.y+t*(.25+.5*k),30.);p.x+=sin(t*.3+k*30.)*.8;a=(.25+.75*k)*smoothstep(0.,3.,p.y)*smoothstep(30.,20.,p.y);vec4 q=modelViewMatrix*vec4(p,1.);gl_PointSize=px*(1.2+1.8*k)*clamp(50./-q.z,.6,2.);gl_Position=projectionMatrix*q;}',
    'varying float a;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(mix(vec3(.3,.8,1.),vec3(1.,.65,.3),step(.8,a))*a*.6*smoothstep(.5,.0,d),1.);}', add)), 6);
  const shaftG = new THREE.CylinderGeometry(3.2, .5, 26, 24, 1, true); shaftG.translate(0, 13, 0);
  const shaftM = shader('varying vec3 n,e;varying float y;void main(){y=uv.y;vec4 q=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;e=-q.xyz;gl_Position=projectionMatrix*q;}',
    'uniform float t;varying vec3 n,e;varying float y;void main(){float f=abs(dot(normalize(n),normalize(e)));gl_FragColor=vec4(vec3(1.,.5,.16)*pow(f,2.5)*pow(1.-y,1.8)*(.15+.03*sin(t*1.3)),1.);}', {...add, side: THREE.DoubleSide});
  const shafts = [0, 1, 2].map(() => put(new THREE.Mesh(shaftG, shaftM), 7));

  const slabM = shader('varying vec2 u,s;void main(){u=uv;s=vec2(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz));gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    'uniform float t,dim;varying vec2 u,s;void main(){vec2 p=min(u,1.-u)*s;float e=min(p.x,p.y),z=(1.-u.y)*s.y;float run=smoothstep(.9,1.,fract(z*.05-t*.16));gl_FragColor=vec4(vec3(.05,.2,.32)*(.45+.3*run)+vec3(.2,.72,1.)*(smoothstep(.09,.02,e)*(.5+.9*run)+exp(-e*7.)*.14),1.)*dim;}', {...add, side: THREE.DoubleSide}, {dim: {value: 1}});
  // Thin rings that circle the three tallest towers
  const orbits = [0, 1, 2].map(i => { const g = new THREE.Group(); for (const [R, y, spin] of [[1.5, .62, .7], [1.15, .8, -1.1]]) { const m = put(new THREE.Mesh(new THREE.TorusGeometry(R, .028, 6, 72), shader('varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', 'uniform float t,k;varying vec2 u;void main(){float a=fract(u.x-t*k);gl_FragColor=vec4(mix(vec3(1.,.5,.16),vec3(1.,.95,.85),pow(a,8.))*(.16+1.3*pow(a,4.)),1.);}', add, {k: {value: spin * .35}})), 7); m.rotation.x = Math.PI / 2 + (i % 2 ? .22 : -.18) * (spin > 0 ? 1 : -1); m.at = y; g.add(m); } scene.add(g); return g; });

  // Streams of light that run from each tactic's tallest tower to the next one
  const streams = new THREE.Group(); scene.add(streams);
  const streamM = shader('varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    'uniform float t;varying vec2 u;void main(){float k=fract(u.x*1.5-t*.38);float a=.1+1.1*pow(k,9.)+.14*step(.5,fract(u.x*22.-t*3.));gl_FragColor=vec4(mix(vec3(.15,.7,1.),vec3(1.,.95,.85),pow(k,14.))*a*smoothstep(0.,.06,u.x)*smoothstep(1.,.94,u.x),1.);}', add);

  // One floating panel with the totals of the map in view
  const card = document.createElement('canvas'); card.width = 1280; card.height = 800;
  const cardT = new THREE.CanvasTexture(card); cardT.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const board = put(new THREE.Mesh(new THREE.PlaneGeometry(8, 5), new THREE.MeshBasicMaterial({map: cardT, transparent: true, depthWrite: false, side: THREE.DoubleSide})), 8);
  function totals() {
    const g = card.getContext('2d'); g.setTransform(2, 0, 0, 2, 0, 0); const rows = [[new Set(cells.map(c => c.t.id)).size, 'techniques'], [tacs.length, 'tactics'], [inside(SOFTWARE).length + (VIEW[matrix].os ? EXTRA.filter(runs).length : 0), 'tools and malware']];
    g.clearRect(0, 0, 640, 400); g.fillStyle = 'rgba(10,44,70,.5)'; g.fillRect(6, 6, 628, 388); g.strokeStyle = 'rgba(95,215,255,.5)'; g.lineWidth = 2; g.strokeRect(6, 6, 628, 388);
    g.strokeStyle = '#8fe6ff'; g.lineWidth = 7; for (const [a, b, i, j] of [[6, 6, 1, 1], [634, 6, -1, 1], [6, 394, 1, -1], [634, 394, -1, -1]]) { g.beginPath(); g.moveTo(a + 44 * i, b); g.lineTo(a, b); g.lineTo(a, b + 44 * j); g.stroke(); }
    g.textBaseline = 'middle'; g.shadowColor = '#2fc4ff'; g.shadowBlur = 16;
    rows.forEach(([n, w], i) => { const y = 82 + i * 118; g.fillStyle = '#fff'; g.font = '800 104px "Sofia Sans Condensed","Arial Narrow",sans-serif'; g.fillText(n, 40, y); const a = g.measureText(n).width; g.fillStyle = '#bfeaff'; g.font = '800 58px "Sofia Sans Condensed","Arial Narrow",sans-serif'; g.fillText(w, 62 + a, y + 10); });
    cardT.needsUpdate = true;
  }

  // A ring and a beam mark the chosen tower
  const glowing = opacity => new THREE.MeshBasicMaterial({...add, opacity, side: THREE.DoubleSide});
  const ring = put(new THREE.Mesh(new THREE.RingGeometry(1, 1.16, 48), glowing(1)), 4); ring.rotation.x = -Math.PI / 2;
  const beam = put(new THREE.Mesh(new THREE.CylinderGeometry(.1, .1, 1, 16, 1, true), glowing(.3)), 7);
  const runner = put(new THREE.Mesh(new THREE.SphereGeometry(.34, 16, 12), new THREE.MeshBasicMaterial()), 7);
  const wave = put(new THREE.Mesh(new THREE.RingGeometry(.94, 1, 64), glowing(1)), 4); wave.rotation.x = -Math.PI / 2; let waved = null, wave0 = 0;
  wave.visible = ring.visible = beam.visible = runner.visible = false;
  const floors = [], labels = [], M = new THREE.Matrix4(), col = new THREE.Color();
  const probe = document.body.appendChild(document.createElement('i')); probe.hidden = true;
  const css = v => { probe.style.color = `var(--${v})`; return getComputedStyle(probe).color; };
  let pal = {}, moved = false, queued = false;

  for (let i = 0; i < 15; i++) {
    // A lit strip of floor under each tactic
    const strip = put(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), slabM), 2); strip.rotation.x = -Math.PI / 2; floors.push(strip);
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 128;
    const tex = new THREE.CanvasTexture(cv); tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const lab = new THREE.Mesh(new THREE.PlaneGeometry(11.2, 1.4), new THREE.MeshBasicMaterial({map: tex, transparent: true, depthWrite: false}));
    // Laid on the floor, reading away from the viewer, so it ends where the towers begin
    lab.rotation.set(-Math.PI / 2, 0, Math.PI / 2); lab.renderOrder = 2; scene.add(lab); labels.push([cv, tex, lab]);
  }

  let wide = 0, corners = [], lift = 4;
  function layout(n) {
    if (n === wide) return; wide = n; corners = [];
    const pitch = n === 1 ? 1.7 : 3.1;
    floors.forEach((f, i) => { f.visible = labels[i][2].visible = i < tacs.length; });
    tacs.forEach((tac, i) => {
      const mine = cells.filter(c => c.tac === tac), x = (i - (tacs.length - 1) / 2) * pitch, rows = Math.ceil(mine.length / n), size = n === 1 ? 1 : 1.25;
      mine.forEach(c => { c.hx = c.x = x + (c.i % n - (n - 1) / 2) * 1.25; c.hz = c.z = Math.floor(c.i / n); });
      floors[i].scale.set(n * 1.25 + .15, rows + .2, 1); floors[i].position.set(x, -.7, (rows - 1) / 2);
      labels[i][2].scale.setScalar(size); labels[i][2].position.set(x, -.68, rows - .1 + 5.6 * size);
      corners.push([x - 1, height(uses(mine[0].t)), -.5], [x + 1, height(uses(mine[0].t)), -.5], [x, 0, rows + tac.n.length * .43 * size]);
    });
    // The panel floats in the empty corner in front of the last tactics
    const edge = (tacs.length - 1) / 2 * pitch, last = Math.max(...tacs.map((k, i) => (i - (tacs.length - 1) / 2) * pitch > edge * .5 ? cells.filter(c => c.tac === k).length / n + k.n.length * .43 * (n === 1 ? 1 : 1.25) : 0));
    board.scale.setScalar(n === 1 ? .95 : 1.1); board.position.set(n === 1 ? edge - 2.6 : edge + 4.5, n === 1 ? 1.6 : 4, n === 1 ? last + 7 : last - 3); lift = board.position.y;
    corners.push([board.position.x + 4.2, 1, board.position.z], [board.position.x, -1, board.position.z]);
  }
  function theme() {
    for (const k of ['bg', 'ink', 'off', 'h1', 'h2', 'h3', 'h4']) pal[k] = css(k);
    totals();
    for (const [i, [cv, tex]] of labels.entries()) {
      const name = tacs[i]?.n || '';
      const g = cv.getContext('2d'); g.clearRect(0, 0, 1024, 128); g.fillStyle = '#e9f8ff'; g.shadowColor = '#22b8ff'; g.shadowBlur = 14;
      g.font = '800 98px "Sofia Sans Condensed","Arial Narrow",sans-serif'; g.textAlign = 'right'; g.textBaseline = 'middle'; g.fillText(name, 1016, 68); tex.needsUpdate = true;
    }
    paint();
  }
  function paint() {
    lineUp();
    mesh.count = cells.length; glowG.setDrawRange(0, cells.length);
    cells.forEach((c, i) => {
      const on = line ? c.ri >= 0 : shown(c.t);
      c.to = line ? (c.ri < 0 ? .1 : Math.max(.5, uses(c.t) / list.top * list.long)) : on ? height(uses(c.t)) + (lit ? .5 : 0) : .1;
      mesh.setColorAt(i, col.set((play ? focus === c : chosen === c.t.id) ? pal.ink : on ? pal[lit && !uses(c.t) ? 'h1' : bin(uses(c.t))] : pal.off)); if (line && !on) { col.multiplyScalar(.07); mesh.setColorAt(i, col); }
      col.toArray(glowG.attributes.tint.array, i * 3); level.array[i] = on ? Math.max(.02, uses(c.t) / max) : 0;
    });
    mesh.instanceColor.needsUpdate = level.needsUpdate = glowG.attributes.tint.needsUpdate = glowG.attributes.level.needsUpdate = true; ring.material.color.set(pal.h3); beam.material.color.set(pal.h3); runner.material.color.set(pal.h3);
    flow(); path(); names(); draw();
  }
  function flow() {
    streams.children.forEach(a => a.geometry.dispose()); streams.clear();
    const calm = !lit && !play && !chosen && !line; board.visible = calm;
    const tall = [...cells].sort((a, b) => b.to - a.to).filter(c => shown(c.t)); shafts.forEach((s, i) => { s.visible = calm && !!tall[i]; s.cell = tall[i]; flares[i].visible = orbits[i].visible = calm && !!tall[i]; });
    if (!calm) return;
    const tips = tacs.map(k => cells.find(c => c.tac === k && shown(c.t))).filter(Boolean).map(c => new THREE.Vector3(c.hx, c.to + .15, c.hz));
    for (let i = 1; i < tips.length; i++) { const a = tips[i - 1], b = tips[i], m = a.clone().add(b).multiplyScalar(.5); m.y = Math.max(a.y, b.y) + 1.6; streams.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, m, b), 24, .06, 5), streamM)); }
    streams.children.forEach(o => { o.renderOrder = 7; });
  }
  // While following an attack, join the steps taken so far with arcs
  function path() {
    arcs.children.forEach(a => { a.geometry.dispose(); a.material.dispose(); }); arcs.clear();
    hop = null; if (!play) return;
    const top = c => new THREE.Vector3(c.hx, c.to + .1, c.hz);
    for (let i = 1; i <= play.i; i++) {
      const a = top(play.steps[i - 1]), b = top(play.steps[i]), mid = a.clone().add(b).multiplyScalar(.5); mid.y = Math.max(a.y, b.y) + 2 + a.distanceTo(b) * .25;
      arcs.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, mid, b), 28, .13, 8), new THREE.MeshBasicMaterial({color: pal.ink})));
      if (i === play.i) { hop = new THREE.QuadraticBezierCurve3(a, mid, b); hop0 = performance.now(); }
    }
  }
  const tip = (c, more = .05) => { const a = c.lean * Math.PI / 2; return [c.x + Math.sin(a) * (c.h + more), c.y + Math.cos(a) * (c.h + more), c.z]; };
  let hop = null, hop0 = 0, rise0 = performance.now(), sway = null, swung = 0;
  const still = matchMedia('(prefers-reduced-motion:reduce)');
  let bloom = null, soft3d = true; const plain = [dome, stars, halo];
  const soften = quad('uniform sampler2D map;uniform vec2 way;varying vec2 u;void main(){vec3 c=texture2D(map,u).rgb*.227;c+=(texture2D(map,u+way*1.385).rgb+texture2D(map,u-way*1.385).rgb)*.316;c+=(texture2D(map,u+way*3.23).rgb+texture2D(map,u-way*3.23).rgb)*.0703;gl_FragColor=vec4(c,1.);}', {map: {value: null}, way: {value: new THREE.Vector2()}});
  const lay = quad('uniform sampler2D map;varying vec2 u;void main(){vec3 c=texture2D(map,u).rgb;gl_FragColor=vec4(c*(.2+.34*max(c.r,max(c.g,c.b))),1.);}', {map: {value: null}}, {transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneMinusDstColorFactor, blendDst: THREE.OneFactor});
  let last = 0, slow = 0, frames = 0, sharp = Math.min(devicePixelRatio || 1, 2);
  function frame(stamp) {
    // At rest the glow moves at about 30 frames a second, which spares the battery
    if (!hurry && stamp - last < 30) { requestAnimationFrame(frame); return; }
    const gap = stamp - last; last = stamp; hurry = false;
    if (!still.matches) clock.value = stamp / 1000 % 3600;
    // If the phone can't keep up, draw a little less sharply
    if (gap < 400) { slow += gap; if (++frames === 40) { if (slow / 40 > 48 && sharp <= 1.35 && bloom) { bloom.forEach(b => b.dispose()); bloom = null; soft3d = false; } else if (slow / 40 > 48 && sharp > 1) { sharp = Math.max(1, sharp - .35); renderer.setPixelRatio(sharp); size(); } slow = frames = 0; } }
    queued = false; let busy = false, rising = false; const now = performance.now(), stageH = $('stage').clientHeight;
    cells.forEach((c, i) => {
      const d = c.to - c.h;
      if (Math.abs(d) > .01 && !still.matches) { if (now - rise0 > tacs.indexOf(c.tac) * 70) c.h += d * .14; busy = rising = true; } else c.h = c.to;
      const up = line && c.ri >= 0, bob = Math.sin(clock.value * .7 + c.hx * 1.7 + c.hz * .9);
      const to = up ? [list.x, LIFT + bob * .06, c.ri * STEP, 1] : [c.hx, bob * .28, c.hz, 0];
      if (Math.abs(to[0] - c.x) + Math.abs(to[2] - c.z) + Math.abs(to[3] - c.lean) + Math.abs(to[1] - c.y) > .08 && !still.matches) {
        const k = .13; c.x += (to[0] - c.x) * k; c.y += (to[1] - c.y) * k; c.z += (to[2] - c.z) * k; c.lean += (to[3] - c.lean) * k; if (Math.abs(to[3] - c.lean) > .01) busy = rising = true;
      } else [c.x, c.y, c.z, c.lean] = to;
      leans.array[i] = c.lean;
      // Crystals scrolled past the heading or the buttons step out of sight
      const sy = up ? list.head + (STEP / 2 + c.ri * STEP - list.scroll) * list.unit : 0; c.gone = line && !up ? c.h < .2 : !!up && (sy < list.head + 8 || sy > stageH - 62);
      M.makeScale(1, Math.max(.01, c.h), 1); M.setPosition(c.x, c.gone ? -900 : c.y, c.z); mesh.setMatrixAt(i, M);
      glowG.attributes.position.setXYZ(i, ...(c.gone ? [0, -900, 0] : tip(c)));
    });
    const fade = slabM.uniforms.dim, dimTo = line ? .22 : 1; fade.value = still.matches ? dimTo : fade.value + (dimTo - fade.value) * .12; for (const l of labels) l[2].material.opacity = line ? fade.value * .5 : fade.value;
    leans.needsUpdate = mesh.instanceMatrix.needsUpdate = glowG.attributes.position.needsUpdate = true;
    for (const s of shafts) if (s.visible) s.position.set(s.cell.x, s.cell.h + s.cell.y, s.cell.z);
    flares.forEach((f, i) => { if (!f.visible) return; f.position.copy(shafts[i].position); const c = shafts[i].cell; orbits[i].position.set(c.x, c.y, c.z); for (const m of orbits[i].children) m.position.y = c.h * m.at; });
    for (const m of shards.children) { m.rotation.y = clock.value * m.spin * 2; m.rotation.x = clock.value * m.spin; }
    streams.visible = !rising; sky.position.copy(cam.position);
    board.rotation.y = Math.atan2(cam.position.x - board.position.x, cam.position.z - board.position.z); board.position.y = lift + Math.sin(clock.value * .8) * .25;
    ring.visible = beam.visible = !!focus;
    if (focus) { ring.position.set(focus.x, .12, focus.z); ring.scale.setScalar(1 + .08 * Math.sin(clock.value * 3)); beam.position.set(focus.x, focus.h + 9, focus.z); beam.scale.y = 18; }
    if (focus !== waved) { waved = focus; wave0 = now; }
    const wk = (now - wave0) / 1400; wave.visible = !!focus && wk < 1 && !still.matches;
    if (wave.visible) { wave.position.copy(ring.position); wave.scale.setScalar(1 + 11 * (1 - (1 - wk) ** 3)); wave.material.opacity = (1 - wk) ** 2; wave.material.color.copy(ring.material.color); }
    runner.visible = !!hop;
    if (hop) { const k = still.matches ? 1 : Math.min(1, (now - hop0) / 1100); runner.position.copy(hop.getPoint(k)); if (k < 1) busy = true; }
    if (trip) {
      const k = Math.min(1, (performance.now() - trip.t0) / trip.ms), s = 1 - (1 - k) ** 3;
      cam.position.lerpVectors(trip.p0, trip.p1, s); orbit.target.lerpVectors(trip.o0, trip.o1, s);
      if (k === 1) trip = null; else busy = true;
    } else if (sway !== null) {
      // One slow turn to each side shows the depth, then the map rests
      const k = (now - sway) / 14000, a = k < 1 ? .2 * Math.sin(k * 2 * Math.PI) : 0, d = cam.position.clone().sub(orbit.target).applyAxisAngle(cam.up, a - swung);
      cam.position.copy(orbit.target).add(d); swung = a; if (k < 1) busy = true; else sway = null;
    }
    orbit.update(); renderer.render(scene, cam);
    if (bloom) {
      // Draw the scene again, very small, blur it, and lay it over the sharp picture as light
      for (const o of plain) o.visible = false; const seen = board.visible; board.visible = false; renderer.setRenderTarget(bloom[0]); renderer.render(scene, cam); renderer.setRenderTarget(null); for (const o of plain) o.visible = true; board.visible = seen;
      const u = soften.children[0].material.uniforms;
      for (const [k, x, y] of [[1, 1, 0], [0, 0, 1], [1, 2.4, 0], [0, 0, 2.4]]) { u.map.value = bloom[1 - k].texture; u.way.value.set(x / bloom[0].width, y / bloom[0].height); run(soften, bloom[k]); }
      lay.children[0].material.uniforms.map.value = bloom[0].texture; renderer.autoClear = false; renderer.render(lay, flat); renderer.autoClear = true;
    }
    flag(); place();
    if (busy) draw(); else if (!still.matches) { queued = true; requestAnimationFrame(frame); }
  }
  // Name the chosen tower
  const pin = $('pin'), at = new THREE.Vector3();
  function flag() {
    pin.hidden = !focus; if (!focus) return;
    if (pin.textContent !== focus.t.n) pin.textContent = focus.t.n; at.set(focus.x, focus.h + focus.y, focus.z).project(cam);
    const {clientWidth: w, clientHeight: h} = $('stage'), half = pin.offsetWidth / 2 + 4;
    pin.style.left = Math.max(half, Math.min((at.x + 1) / 2 * w, w - half)) + 'px'; pin.style.top = Math.max(34, (1 - at.y) / 2 * h - 8) + 'px';
  }
  // Name the tallest towers, so the map says something before the first tap
  const tops = [];
  function names() {
    const seen = new Set(); tops.length = 0; $('names').textContent = ''; $('names').className = line ? 'line' : '';
    if (line) for (const c of list.rows) { const el = document.createElement('span'), n = document.createElement('b'); el.textContent = c.t.n; n.textContent = uses(c.t); el.style.maxWidth = list.wide + 'px'; $('names').append(el, n); c.tag = [el, n]; }
    if (focus || line) return;
    for (const c of [...cells].sort((a, b) => b.to - a.to)) {
      if (tops.length === 3) break; if (seen.has(c.t.id) || !shown(c.t)) continue; seen.add(c.t.id);
      const el = document.createElement('span'), n = document.createElement('b'); n.textContent = uses(c.t); el.append(c.t.n + ' ', n); $('names').append(el); tops.push([c, el, el.offsetWidth]);
    }
  }
  function place() {
    const {clientWidth: w, clientHeight: h} = $('stage'), used = [], nt = $('note'), low = nt.textContent ? nt.offsetTop + nt.offsetHeight + 4 : 4, right = nt.offsetLeft + nt.offsetWidth;
    if (line) for (const c of list.rows) {
      at.set(...tip(c, .3)).project(cam); const y = (1 - at.y) / 2 * h, gone = c.gone || c.lean < .9;
      for (const el of c.tag) { el.style.top = y + 'px'; el.style.opacity = gone ? 0 : 1; } c.tag[1].style.left = (at.x + 1) / 2 * w + 4 + 'px';
    }
    for (const [c, el, width] of tops) {
      at.set(...tip(c, 0)).project(cam);
      const x = Math.max(width / 2 + 4, Math.min((at.x + 1) / 2 * w, w - width / 2 - 4)), y = Math.max((1 - at.y) / 2 * h - 7, (x - width / 2 < right ? low : 4) + 24);
      const clash = y > h || used.some(([a, b, q]) => Math.abs(a - x) < (q + width) / 2 + 4 && Math.abs(b - y) < 26);
      el.style.visibility = clash ? 'hidden' : ''; if (clash) continue;
      used.push([x, y, width]); el.style.left = x + 'px'; el.style.top = y + 'px';
    }
  }
  let trip = null, hurry = true;
  // A chosen row lifts off the map and lies down as a list: one crystal per attack, seen from above
  const LIFT = 20, STEP = 1.25, pen = document.createElement('canvas').getContext('2d');
  const list = {rows: [], x: 0, long: 1, top: 1, wide: 0, unit: 1, head: 0, scroll: 0, most: 0};
  function lineUp() {
    for (const c of cells) c.ri = -1;
    orbit.enabled = !line; if (!line) return;
    const {clientWidth: w, clientHeight: h} = $('stage'), nt = $('note');
    list.rows = cells.filter(c => c.tac === line && shown(c.t)); list.rows.forEach((c, i) => { c.ri = i; });
    list.top = Math.max(1, ...list.rows.map(c => uses(c.t))); list.head = nt.offsetTop + nt.offsetHeight + 10;
    const room = h - list.head - 64;
    pen.font = (small.matches ? '600 13px' : '600 14px') + ' "Instrument Sans",system-ui,sans-serif';
    const full = Math.max(0, ...list.rows.map(c => pen.measureText(c.t.n).width)) + 8;
    list.wide = Math.ceil(Math.min(w * .64, full));
    const pitch = Math.max(full > list.wide ? 29 : 24, Math.min(46, room / Math.max(1, list.rows.length)));   // long names take two lines
    list.unit = pitch / STEP; list.most = Math.max(0, (list.rows.length * pitch - room) / list.unit);
    list.x = (16 + list.wide + 14 - w / 2) / list.unit; list.long = Math.min(60, (Math.min(w, 900) - 16 - list.wide - 14 - 52) / list.unit);
  }
  function aim(ms = 900) {
    const {clientHeight: h} = $('stage'), tall = h / list.unit, z = tall / 2 - (list.head / list.unit + STEP / 2) + list.scroll;
    const far = tall / 2 / Math.tan(cam.fov * Math.PI / 360); moved = true;
    travel(new THREE.Vector3(0, LIFT + far, z + far * .0005), new THREE.Vector3(0, LIFT, z), ms);
  }
  const roll = by => { const to = Math.max(0, Math.min(list.most, list.scroll + by / list.unit)); if (to !== list.scroll) { list.scroll = to; aim(0); } };
  const openLine = () => { list.scroll = 0; aim(); };
  function travel(pos, target, ms = 800) {
    sway = null;
    if (still.matches || !ms) { cam.position.copy(pos); orbit.target.copy(target); trip = null; }
    else trip = {t0: performance.now(), ms, p0: cam.position.clone(), o0: orbit.target.clone(), p1: pos, o1: target};
    draw();
  }
  function visit(c) { moved = true; const y = c.to * .5, k = play ? 1.45 : 1.1; travel(new THREE.Vector3(c.hx + 5 * k, y + 17 * k, c.hz + 21 * k), new THREE.Vector3(c.hx, y, c.hz)); }
  function draw() { hurry = true; if (!queued) { queued = true; requestAnimationFrame(frame); } }

  // Centre the map and move back just far enough to show all of it
  function fit(dir, ms) {
    const p0 = cam.position.clone(), o0 = orbit.target.clone();
    const v = new THREE.Vector3(), d = new THREE.Vector3(...dir).normalize(), R = new THREE.Vector3(), U = new THREE.Vector3(), tan = Math.tan(cam.fov * Math.PI / 360);
    orbit.target.set(0, 0, 10); let dist = 60;
    for (let n = 0; n < 12; n++) {
      cam.position.copy(orbit.target).addScaledVector(d, dist); cam.lookAt(orbit.target); cam.updateMatrixWorld();
      let l = 9, r = -9, b = 9, t = -9;
      for (const p of corners) { v.set(...p).project(cam); l = Math.min(l, v.x); r = Math.max(r, v.x); b = Math.min(b, v.y); t = Math.max(t, v.y); }
      R.setFromMatrixColumn(cam.matrixWorld, 0); U.setFromMatrixColumn(cam.matrixWorld, 1);
      const low = small.matches && !$('panel').hidden ? .02 : .1;   // room for the note above and the buttons below
      orbit.target.addScaledVector(R, (l + r) / 2 * dist * tan * cam.aspect).addScaledVector(U, ((b + t) / 2 + .1 - low) * dist * tan);
      dist *= Math.max((r - l) / 1.88, (t - b) / 1.56);
    }
    const target = orbit.target.clone(), pos = target.clone().addScaledVector(d, dist);
    cam.position.copy(p0); orbit.target.copy(o0); travel(pos, target, ms);
  }
  const home = ms => { moved = false; fit(cam.aspect < 1 ? [.2, .8, 1] : [.26, .5, 1], ms); };
  const size = () => { const {clientWidth: w, clientHeight: h} = $('stage'); renderer.setPixelRatio(sharp); renderer.setSize(w, h, false); px.value = sharp; if (bloom) bloom.forEach(b => b.dispose()); const k = 300 / Math.max(w, h); bloom = soft3d && [0, 1].map(() => new THREE.WebGLRenderTarget(Math.round(w * k), Math.round(h * k))); halo.material.uniforms.tall.value = h * sharp * 1.6; };
  let opened = false;
  const sizer = new ResizeObserver(() => {
    const {clientWidth: w, clientHeight: h} = $('stage'); if (!w || !h) return;
    size(); cam.aspect = w / h; cam.updateProjectionMatrix();
    const n = cam.aspect < 1 ? 1 : 2; if (n !== wide) { layout(n); path(); moved = false; }
    if (line) { const first = !opened; opened = true; paint(); list.scroll = Math.min(list.scroll, list.most); return aim(first ? 900 : 0); }
    if (!opened) { opened = true; cam.position.set(-34, 12, 48); orbit.target.set(0, 3, 8); home(1800); setTimeout(() => { if (!moved && !focus && !line && !still.matches) { sway = performance.now(); swung = 0; draw(); } }, 2600); } else if (focus) visit(focus); else moved ? draw() : home(0);
  });
  orbit.addEventListener('change', draw); orbit.addEventListener('start', () => { moved = true; trip = null; sway = null; });
  $('reset').onclick = () => home(); $('top').onclick = () => { moved = true; fit([0, 1, .02]); };

  const ray = new THREE.Raycaster(), P = new THREE.Vector2(), V = new THREE.Vector3();
  function pick(e, reach) {
    const r = canvas.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
    P.set(px / r.width * 2 - 1, 1 - py / r.height * 2); ray.setFromCamera(P, cam);
    const hit = ray.intersectObject(mesh)[0]; if (hit) return cells[hit.instanceId];
    let best = null, near = reach;   // a finger is wider than a tower, so take the closest one
    for (const c of cells) { V.set(...tip(c, 0)).project(cam); const d = Math.hypot((V.x + 1) / 2 * r.width - px, (1 - V.y) / 2 * r.height - py); if (d < near) { near = d; best = c; } }
    return best;
  }
  // The row under the finger: its crystals, its plate or its name
  function pickLine(e) {
    const c = pick(e, 0); if (c) return c.tac;
    const hit = ray.intersectObjects([...floors, ...labels.map(l => l[2])].filter(o => o.visible))[0];
    if (hit) { const i = floors.indexOf(hit.object); return tacs[i < 0 ? labels.findIndex(l => l[2] === hit.object) : i]; }
    return pick(e, 22)?.tac;
  }
  function pickItem(e) {
    const r = canvas.getBoundingClientRect(), y = e.clientY - r.top; if (y < list.head - 6 || y > r.height - 60) return null;
    return list.rows.find(c => { V.set(...tip(c, 0)).project(cam); return Math.abs((1 - V.y) / 2 * r.height - y) <= STEP * list.unit / 2; });
  }
  let down = null, fingers = 0, pull = null;
  canvas.addEventListener('wheel', e => { if (line) { e.preventDefault(); roll(e.deltaY); } }, {passive: false});
  canvas.addEventListener('pointermove', e => { if (line && pull !== null && e.buttons) { roll(pull - e.clientY); pull = e.clientY; } });
  canvas.addEventListener('pointerdown', e => { pull = e.clientY; });
  canvas.addEventListener('pointerdown', e => { fingers++; down = fingers === 1 ? [e.clientX, e.clientY] : null; $('tip').hidden = true; });
  addEventListener('pointerup', () => { fingers = Math.max(0, fingers - 1); }); addEventListener('pointercancel', () => { fingers = 0; down = null; });
  canvas.addEventListener('pointerup', e => {
    if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 8) {
      if (!line && !lit && !chosen && !play) { const k = pickLine(e); if (k) go(lineId(k)); }
      else { const c = line ? pickItem(e) : pick(e, 22); if (c) { focus = c; go(c.t.id); } }
    }
    down = null;
  });
  canvas.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse' || e.buttons) return;
    const c = line ? pickItem(e) : pick(e, 0), tip = $('tip'); tip.hidden = !c || !!line; canvas.style.cursor = c ? 'pointer' : 'grab'; if (!c) return;
    tip.textContent = `${c.t.n}, ${usesText(c.t)}`;
    const r = canvas.getBoundingClientRect();
    tip.style.left = Math.max(4, Math.min(e.clientX - r.left + 14, r.width - tip.offsetWidth - 6)) + 'px'; tip.style.top = Math.max(4, e.clientY - r.top - 40) + 'px';
  });
  canvas.addEventListener('pointerleave', () => { $('tip').hidden = true; });
  theme(); sizer.observe($('stage'));
  document.fonts?.load('800 98px "Sofia Sans Condensed"').then(theme, () => {});
  const reload = () => { rise0 = performance.now(); layout.call(null, (wide = 0, cam.aspect < 1 ? 1 : 2)); theme(); };
  return {paint, home, visit, reload, openLine, more: () => list.most > 0};
}

// ---------- Panels ----------
const usesText = t => t.x === 'e' ? plural(uses(t), 'group') : plural(uses(t), 'recorded use');
const PATH = {T: 'techniques', S: 'software', G: 'groups', C: 'campaigns', M: 'mitigations'};
const link = id => `<a href="https://attack.mitre.org/${PATH[id[0]]}/${id.replace('.', '/')}">${id} on MITRE</a>`;
const nameOf = id => find(id).n;
const byName = ids => [...ids].sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
const cut = (d, n = 110) => d.length > n ? d.slice(0, n - 2).replace(/\s\S*$/, '') + '…' : d;
function tags(ids, empty, cap = 14) {
  if (!ids.length) return `<p class="meta">${empty}</p>`;
  return `<div class="tags">${ids.slice(0, cap).map(tag).join('')}</div>` + (ids.length > cap ? `<button class="more" data-more="${ids.slice(cap).join()}">Show ${ids.length - cap} more</button>` : '');
}
const tag = i => `<button data-go="${i}">${esc(nameOf(i))}</button>`;
const row = (id, name, sub, n) => `<button class="row" data-go="${id}"><span><b>${esc(name)}</b><small>${esc(sub)}</small></span><em>${n}</em></button>`;
const split = ids => [ids.filter(i => soft.get(i).k === 'tool'), ids.filter(i => soft.get(i).k === 'malware')];
const alias = a => a.length ? `<p class="meta">Also called ${esc(a.join(', '))}</p>` : '';
const goals = t => TACTICS.filter(k => t.t.includes(k.k)).map(k => k.n).join(', ');
const here = ids => ids.filter(i => sees(tech.get(i)));

// Examples arrive after the map, so the first view is quick
const told = new Map(), story = new Map();
const tale = ([who, , text]) => `<li>${tag(who)}<p>${esc(text)}</p></li>`;
const weight = id => (camp.has(id) ? 1000 : group.has(id) ? 500 : 0) + find(id).t.length;
const tellers = t => (told.get(t) || []).filter(x => !defence.has(x[0])).sort((a, b) => weight(b[0]) - weight(a[0]));
const advisers = t => (told.get(t) || []).filter(x => defence.has(x[0]));
function tales(list, title, kind, word) {
  if (!list.length) return '';
  return `<h3>${title}</h3><ul class="tales">${list.slice(0, 3).map(tale).join('')}</ul>` + (list.length > 3 ? `<button class="more" data-${kind}="${list[0][1]}">Show ${list.length - 3} more ${word}</button>` : '');
}
// One step per tactic: the most widely used technique there, without repeats
function route3d(who) {
  const used = new Set(), mine = new Set(who.t), steps = [];
  for (const tac of tacs) {
    const own = cells.filter(c => c.tac === tac && mine.has(c.t.id) && !used.has(c.t.id)), c = own.find(c => story.has(who.id + c.t.id)) || own[0];
    if (c) { used.add(c.t.id); steps.push(c); }
  }
  return steps;
}
let timer = 0;
function auto(on) { clearInterval(timer); timer = 0; if (on) timer = setInterval(() => play && play.i < play.steps.length - 1 ? step(play.i + 1) : (auto(false), step(play.i)), 5000); }
function step(i) {
  play.i = i; const c = play.steps[i], who = play.who, n = play.steps.length; chosen = c.t.id; focus = c;
  if (i === n - 1) auto(false);
  const mine = new Set(c.t.w), used = who.w.filter(w => mine.has(w));
  $('body').innerHTML = `<h2>${esc(c.tac.n)}</h2><p class="meta">${esc(who.n)}, step ${i + 1} of ${n}</p><p class="big">${esc(c.t.n)}</p><p>${esc(story.get(who.id + c.t.id) || c.t.d.split('. ')[0] + '.')}</p>
<div class="steps"><button data-step="${i - 1}" ${i ? '' : 'disabled'}>Back</button>${i < n - 1 ? `<button data-auto>${timer ? 'Pause' : 'Auto play'}</button><button class="main" data-step="${i + 1}">Next</button>` : '<button class="main" data-stop>Finish</button>'}</div>
<h3>Its software that can do this</h3>${tags(used, 'None recorded.')}<p class="meta">${camp.has(who.id) ? 'All steps come from this one campaign, shown in MITRE’s order of goals. The real order may differ.' : 'Steps follow MITRE’s order of goals, with one technique for each. They are drawn from several reports, not one real attack.'}</p><button class="more" data-go="${c.t.id}">Read about this technique</button>`;
  $('body').scrollTop = 0; $('note').textContent = ''; gl?.paint(); gl?.visit(c);
}
function brief(d) {
  const m = d.match(/^.{120,}?[a-z)][.](?= [A-Z])/), at = m ? m[0].length : d.length;
  return d.length > at + 40 ? `<p>${esc(d.slice(0, at))}</p><details><summary>More detail</summary><p>${esc(d.slice(at).trim())}</p></details>` : `<p>${esc(d)}</p>`;
}
function techView(t) {
  const own = EXTRA.filter(x => runs(x) && x.t.includes(t.id)).map(x => x.id), [tl, ml] = split(kitOf(t)), subs = t.s.filter(runs), tips = advisers(t.id), quiet = t.m.filter(m => !tips.some(x => x[0] === m));
  return `<h2>${esc(t.n)}</h2><p class="meta">${link(t.id)}. ${VIEW[matrix].n}: ${esc(goals(t))}</p>${brief(t.d)}
<h3>Tools used (${tl.length})</h3>${tags(tl, 'MITRE names no tool for this technique.')}${own.length ? `<h3>Other tools (${own.length}) ${BADGE}</h3>${tags(own, '')}` : ''}<h3>Malware (${ml.length})</h3>${tags(ml, 'MITRE names no malware for this technique.', 10)}<h3>Threat groups (${t.g.length})</h3>${tags(byName(t.g), 'No tracked group is recorded using it.')}
${tales(tellers(t.id), 'How hackers did it', 'tales', 'examples')}${tales(tips, 'How to defend', 'tips', 'defences')}${quiet.length ? (tips.length ? '' : '<h3>How to defend</h3>') + tags(quiet, '') : tips.length ? '' : '<h3>How to defend</h3><p class="meta">MITRE lists no specific defence.</p>'}
${subs.length ? `<h3>Sub-techniques (${subs.length})</h3>` + subs.map(s => `<details><summary>${esc(s.n)}</summary><p>${esc(s.d)}</p><p class="meta">${plural(s.g, 'group')}. ${link(s.id)}</p>${s.w.length ? '<h3>Tools and malware</h3>' + tags(s.w, '', 8) : ''}</details>`).join('') : ''}
${t.p.length ? `<h3>Platforms</h3><p>${esc(t.p.map(p => p === 'PRE' ? 'Before entry' : p === 'iOS' ? 'iPhone (iOS)' : p).join(', '))}</p>` : ''}`;
}
// A program only belongs to the phone systems it runs on
const fits = (o, m) => o.t.some(i => sees(tech.get(i), m)) && !(VIEW[m].os && o.p && !o.p.includes(VIEW[m].os));
// Techniques in the matrix on show, with buttons for any others
function techRows(o, title) {
  const other = Object.keys(VIEW).filter(m => m !== matrix && fits(o, m)), mine = new Set(here(o.t));
  return `<h3>${title} (${plural(mine.size, 'technique')} in ${VIEW[matrix].n})</h3>${other.map(m => `<button class="more" data-on="${m}" data-id="${o.id}">Show its ${o.t.filter(i => sees(tech.get(i), m)).length} in ${VIEW[m].n}</button> `).join('')}` +
    (TECHNIQUES.filter(t => mine.has(t.id)).map(t => row(t.id, t.n, story.get(o.id + t.id) || goals(t), uses(t))).join('') || '<p class="meta">None recorded.</p>');
}
const follow = o => here(o.t).length > 1 ? `<div class="steps"><button class="main" data-play="${o.id}">Follow the attack</button></div>` : '';
const MONTHS = 'January February March April May June July August September October November December'.split(' ');
const month = y => `${MONTHS[+y.slice(5) - 1]} ${y.slice(0, 4)}`;
const when = c => c.y[0] === c.y[1] ? month(c.y[0]) : `${month(c.y[0])} to ${month(c.y[1])}`;
const kit = o => { const [tl, ml] = split(o.w); return `<h3>Tools (${tl.length})</h3>${tags(tl, 'None recorded.', 30)}<h3>Malware (${ml.length})</h3>${tags(ml, 'None recorded.', 30)}`; };
const BADGE = '<span class="badge">Not from MITRE</span>';
const SORT = {spy: ['Commercial spyware or exploit kit', 'Install iOS and Android updates as soon as they arrive. People at high risk can switch on Lockdown Mode on iPhone or Advanced Protection on Android.'], unlock: ['Phone unlocking tool', 'Use a long passcode with letters, keep the phone updated, and switch it off before it could leave your hands. Newer models are harder to unlock.'], rat: ['Remote access tool', 'Install apps only from the official store, and question any app that asks for messages, contacts or accessibility access it doesn’t need.'], test: ['Security testing tool', 'Install apps only from the official store, don’t root or jailbreak the phone, and keep USB debugging off. App makers can check for altered copies and rooted phones.']};
const extraView = x => `<h2>${esc(x.n)}</h2><p>${BADGE}</p><p class="meta">${SORT[x.c][0]}, for ${x.p.join(' and ')}. ${x.hit ? 'Reported in real attacks.' : 'The sources here describe the tool, not an attack with it.'}</p><p>${esc(x.d)}</p><h3>How to defend</h3><p>${esc(SORT[x.c][1])}</p><h3>Sources</h3><ul>${x.src.map(([n, u]) => `<li><a href="${esc(u)}">${esc(n)}</a></li>`).join('')}</ul>${techRows(x, 'What it can do')}<p class="meta">These links to techniques were made for this map from the sources above. They don’t change the height of the towers.</p>`;
const softView = s => `<h2>${esc(s.n)}</h2><p class="meta">${s.k === 'tool' ? 'Tool' : 'Malware'}. ${link(s.id)}</p>${alias(s.a)}<p>${esc(s.d)}</p><h3>Used by (${plural(s.g.length, 'group')})</h3>${tags(byName(s.g), 'No tracked group is recorded using it.', 20)}${techRows(s, 'What it is used for')}`;
const groupView = g => { const own = CAMPAIGNS.filter(c => c.g.includes(g.id)).map(c => c.id); return `<h2>${esc(g.n)}</h2><p class="meta">Threat group. ${link(g.id)}</p>${follow(g)}${alias(g.a)}<p>${esc(g.d)}</p>${own.length ? `<h3>Campaigns (${own.length})</h3>${tags(own, '')}` : ''}${kit(g)}${techRows(g, 'What it does')}`; };
const campView = c => `<h2>${esc(c.n)}</h2><p class="meta">Campaign, ${when(c)}. ${link(c.id)}</p>${follow(c)}${brief(c.d)}<h3>Attributed to</h3>${tags(c.g, 'MITRE names no tracked group.')}${kit(c)}${techRows(c, 'What happened')}`;
const defView = d => `<h2>${esc(d.n)}</h2><p class="meta">Defence. ${link(d.id)}</p><p>${esc(d.d)}</p>${techRows(d, 'Helps against')}`;

const inside = rows => rows.filter(r => r.x.includes(VIEW[matrix].x) && (matrix === 'e' || fits(r, matrix)));
const both = () => VIEW[matrix].os ? 'MITRE doesn’t say which phone system each one attacked. ' : '';
const count = () => matrix === 'e' ? 'how many threat groups use each one' : 'how many groups, campaigns, tools and malware are recorded using each one';
const softList = (kind, title, intro) => { const r = inside(SOFTWARE).filter(s => s.k === kind); return `<h2>${title}</h2><p>${r.length ? `${r.length} recorded for ${VIEW[matrix].n}. The number is how many threat groups use each one. ${intro}` : `MITRE records none for ${VIEW[matrix].n}. Look under Malware, or switch matrix at the top.`}</p>` + r.map(s => row(s.id, s.n, cut(s.d), s.g.length)).join(''); };
const lists = {
  attacks: () => `<h2>${VIEW[matrix].n} attacks</h2><p>In MITRE’s order. The number is ${count()}.</p>` + tacs.map(k => { const r = cells.filter(c => c.tac === k).map(c => c.t); return `<details><summary>${esc(k.n)} (${r.length})</summary><p>${esc(k.d)}</p>${r.map(t => row(t.id, t.n, `${plural(t.s.filter(runs).length, 'sub-technique')}, ${plural(kitOf(t).length, 'tool or malware').replace('malwares', 'malware')}`, uses(t))).join('')}</details>`; }).join(''),
  tools: () => {
    const more = EXTRA.filter(x => VIEW[matrix].os && runs(x)), block = (hit, title, text) => { const r = more.filter(x => !!x.hit === hit); return `<h3>${title} (${r.length}) ${BADGE}</h3><p>${text}</p>` + r.map(x => row(x.id, x.n, `${SORT[x.c][0]}. ${cut(x.d)}`, '')).join(''); };
    if (!more.length) return softList('tool', 'Tools hackers use', 'Many are ordinary admin programs.');
    const r = inside(SOFTWARE).filter(s => s.k === 'tool');
    return `<h2>${VIEW[matrix].n} tools</h2><p>${r.length + more.length} tools. MITRE lists ${r.length || 'none'}, so ${more.length} more come from security researchers, each with its source.</p>` + (r.length ? `<h3>Listed by MITRE (${r.length})</h3>` + r.map(s => row(s.id, s.n, cut(s.d), '')).join('') : '') +
      block(true, 'Reported in real attacks', 'Researchers have found these used against people.') + block(false, 'Other tools that can be misused', 'Mostly made for security testing or police work.');
  },
  malware: () => softList('malware', 'Malware', ''),
  groups: () => { const r = inside(GROUPS); return `<h2>Threat groups</h2><p>${plural(r.length, 'group')} ${VIEW[matrix].os ? 'using techniques that work on' : 'recorded for'} ${VIEW[matrix].n}. ${both()}The number is how many of its techniques each one uses.</p>` + r.map(g => row(g.id, g.n, g.a.slice(0, 4).join(', '), here(g.t).length)).join(''); },
  campaigns: () => { const r = inside(CAMPAIGNS); return `<h2>Real campaigns</h2><p>${plural(r.length, 'real operation')} ${VIEW[matrix].os ? 'using techniques that work on' : 'recorded for'} ${VIEW[matrix].n}, newest first. ${both()}Open one and follow it step by step. The number is how many techniques were used.</p>` + r.map(c => row(c.id, c.n, when(c), here(c.t).length)).join(''); },
  defences: () => { const r = inside(DEFENCES).map(d => [d, here(d.t).length]).sort((a, b) => b[1] - a[1]); return `<h2>Defences</h2><p>Tap one to light up the attacks it helps against. The number is how many ${VIEW[matrix].n} techniques that is.</p>` + r.map(([d, n]) => row(d.id, d.n, cut(d.d), n)).join(''); },
  about: () => `<h2>About this map</h2><p>Each tower is one attack technique in MITRE ATT&amp;CK, version 20.2 (23 December 2026). It holds all three of MITRE’s matrices:</p><ul>${Object.entries({e: 'Enterprise', m: 'Mobile', i: 'ICS'}).map(([m, n]) => { const r = TECHNIQUES.filter(t => t.x === m); return `<li>${n}: ${TACTICS.filter(k => k.x === m).length} tactics, ${r.length} techniques and ${r.reduce((a, t) => a + t.s.length, 0)} sub-techniques${m === 'm' ? `. ${TECHNIQUES.filter(t => sees(t, 'a')).length} of the techniques work on Android and ${TECHNIQUES.filter(t => sees(t, 'o')).length} on iOS (iPhone and iPad), and many work on both. MITRE doesn’t say which phone system a group or campaign attacked, so those appear under both when the technique works on both` : m === 'i' ? ', for factories, power and other industrial control systems' : ''}</li>`; }).join('')}</ul><p>Taller means more recorded use. The colour goes from grey-blue (none recorded) through blue, cyan and orange to glowing gold (the most). The moving lines between towers, the dust and the small loose crystals are only decoration. In Enterprise that is the number of threat groups. MITRE records few groups for Mobile and ICS, so there it is groups, campaigns, tools and malware together. Heights can’t be compared between matrices.</p><p>A technique that serves several goals has a tower in each column. Counts cover a technique and its sub-techniques. They reflect what MITRE has recorded from public reports, not how often attacks happen. MITRE calls software a tool when it also has legitimate uses, and malware when it is made for attacks.</p><p>The ${EXTRA.length} extra mobile tools marked “Not from MITRE” come from the security research named on each one. They don’t change the height of any tower.</p><p>This is an independent project, not a MITRE publication.</p><h3>MITRE licence</h3><p class="lic">The MITRE Corporation (MITRE) hereby grants you a non-exclusive, royalty-free license to use ATT&amp;CK® for research, development, and commercial purposes. Any copy you make for such purposes is authorized provided that you reproduce MITRE's copyright designation and this license in any such copy.</p><p class="lic">© 2026 The MITRE Corporation. This work is reproduced and distributed with the permission of The MITRE Corporation.</p><p class="lic">MITRE does not claim ATT&amp;CK enumerates all possibilities for the types of actions and behaviors documented as part of its adversary model and framework of techniques. ATT&amp;CK is provided on an "as is" basis, without warranty. The full disclaimer is in MITRE’s <a href="https://github.com/mitre-attack/attack-stix-data/blob/master/LICENSE.txt">licence file</a>.</p>`
};

let drawn = false;
function setMatrix(m) {
  if (m !== matrix || !drawn) {
    drawn = true;
    build(m); focus = line = null; platform = '';
    $('plat').innerHTML = '<option value="">All platforms</option>' + [...new Set(cells.flatMap(c => c.t.p))].sort().map(p => `<option value="${esc(p)}">${esc(p === 'PRE' ? 'Before entry' : p)}</option>`).join('');
    $('plat').hidden = !!VIEW[m].os;   // the tab already names the phone system
    lit = null; gl?.reload(); gl?.home(0);
  }
  document.querySelectorAll('[data-m]').forEach(b => b.setAttribute('aria-pressed', b.dataset.m === m));
}
let litName = '', current = '';
function show(id, m) {
  auto(false); play = null; current = id;
  const o = find(id), at = /^row-([eaoi])-(\d+)$/.exec(id), had = line, t = tech.get(id), list = Object.hasOwn(lists, id) && lists[id];
  if (t) { if (!sees(t)) setMatrix(Object.keys(VIEW).find(k => sees(t, k))); }
  else if (o && (m || !fits(o, matrix))) setMatrix(m || Object.keys(VIEW).find(k => fits(o, k)) || matrix);
  if (at && at[1] !== matrix) setMatrix(at[1]);
  line = gl && at && tacs[+at[2]] || null; if (line) lastLine = id; else if (!t) lastLine = '';
  const was = focus; chosen = t ? id : null;
  if (o && !t) { lit = new Set(here(o.t)); litName = o.n; } else if (!t || !lit?.has(id)) lit = null;
  focus = t ? (was && was.t === t ? was : cells.find(c => c.t === t)) : null;
  $('body').innerHTML = t ? techView(t) : soft.has(id) ? softView(o) : group.has(id) ? groupView(o) : camp.has(id) ? campView(o) : defence.has(id) ? defView(o) : extra.has(id) ? extraView(o) : list ? list() : '';
  $('panel').hidden = !(o || list); $('body').scrollTop = 0;
  document.querySelectorAll('[data-l]').forEach(b => b.setAttribute('aria-pressed', b.dataset.l === id));
  note(); gl?.paint();
  $('stage').classList.toggle('inline', !!line); $('back').hidden = $('prev').hidden = $('next').hidden = !line; $('top').hidden = $('reset').hidden = !!line; $('plat').hidden = !!line || !!VIEW[matrix].os;
  if (line) { gl.openLine(); note(); } else if (focus) gl?.visit(focus); else if (was || had) gl?.home();
}
function note() {
  if (play) return;
  if (line) { const n = new Set(cells.filter(c => c.tac === line && shown(c.t)).map(c => c.t.id)).size, b = document.createElement('strong'); b.textContent = line.n; $('note').replaceChildren(b, `${plural(n, 'attack')}${platform ? ` on ${$('plat').selectedOptions[0].text}` : ''}. The number is ${matrix === 'e' ? 'hacker groups using it' : 'recorded uses'}. Tap one to read it.${gl.more() ? ' Drag up for more.' : ''}`); return; }
  const all = TECHNIQUES.filter(t => sees(t)), n = all.filter(shown).length, verb = defence.has(current) ? 'helps against' : 'lights up';
  $('note').textContent = !gl ? 'This device could not start 3D graphics. The lists below hold all the same content.' : platform ? `${plural(n, 'technique')} ${lit ? `of ${litName} ` : ''}on ${$('plat').selectedOptions[0].text}` : lit ? `${litName} ${verb} ${plural(lit.size, 'technique')}` : small.matches && !$('panel').hidden ? '' : `${all.length} ${VIEW[matrix].n} techniques. Taller means more ${matrix === 'e' ? 'hacker groups use it' : 'recorded use by hackers'}. Drag to turn, pinch or scroll to zoom. Tap a row to see all its attacks.`;
}
const WORDS = {enterprise: 'e', android: 'a', ios: 'o', iphone: 'o', ics: 'i', mobile: 'a'};
function route() {
  const h = location.hash.slice(1), up = h.toUpperCase();
  if (Object.hasOwn(WORDS, h)) setMatrix(WORDS[h]);
  show(find(up) ? up : h);
}
function go(id) { $('hits').hidden = true; if (location.hash.slice(1) === id.toLowerCase()) return show(id); location.hash = id.toLowerCase(); }
const close = () => go(chosen && lastLine ? lastLine : Object.keys(WORDS).find(w => WORDS[w] === matrix));
addEventListener('hashchange', route);
document.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!e.target.closest('.find')) $('hits').hidden = true;
  if (!b) return;
  const d = b.dataset;
  if (d.play) { const who = find(d.play); play = {who, i: 0}; play.steps = route3d(who); lit = new Set(here(who.t)); step(0); }
  else if (d.step) { if (timer) auto(true); step(+d.step); }
  else if ('auto' in d) { const on = !timer; auto(on); step(on ? play.i + 1 : play.i); }
  else if ('stop' in d) show(play.who.id);
  else if (d.tales || d.tips) { b.previousElementSibling.innerHTML = (d.tales ? tellers(d.tales) : advisers(d.tips)).map(tale).join(''); b.remove(); }
  else if (d.more) { b.previousElementSibling.insertAdjacentHTML('beforeend', d.more.split(',').map(tag).join('')); b.remove(); }
  else if (d.on) show(d.id, d.on);
  else if (d.m) { if (Object.hasOwn(lists, current)) { setMatrix(d.m); show(current); } else go(Object.keys(WORDS).find(w => WORDS[w] === d.m)); }
  else if (d.l && b.getAttribute('aria-pressed') === 'true') close();
  else if (d.go || d.l) go(d.go || d.l);
});
$('plat').onchange = () => { platform = $('plat').value; note(); gl?.paint(); };
$('close').onclick = close; $('back').onclick = close;
const hopLine = by => go(lineId(tacs[(tacs.indexOf(line) + by + tacs.length) % tacs.length]));
$('prev').onclick = () => hopLine(-1); $('next').onclick = () => hopLine(1);
addEventListener('keydown', e => { if (line && e.target !== $('q')) { if (e.key === 'Escape') close(); if (e.key === 'ArrowLeft') hopLine(-1); if (e.key === 'ArrowRight') hopLine(1); } });

const KIND = {T: 'Technique', G: 'Threat group', C: 'Campaign', M: 'Defence'};
const index = [...SOFTWARE, ...EXTRA, ...GROUPS, ...CAMPAIGNS, ...TECHNIQUES, ...DEFENCES].map(x => ({id: x.id, n: x.n, kind: x.k === 'extra' ? 'tool, not from MITRE' : x.k ? (x.k === 'tool' ? 'Tool' : 'Malware') : (tech.has(x.id) ? Object.keys(VIEW).filter(k => sees(x, k)).map(k => VIEW[k].n).join(' and ') + ' ' : '') + KIND[x.id[0]].toLowerCase(), hay: [x.id, x.n, ...(x.a || []), ...(x.s || []).flatMap(s => [s.id, s.n])].map(v => v.toLowerCase())}));
function search() {
  const q = $('q').value.trim().toLowerCase(), box = $('hits'); box.hidden = q.length < 2; if (box.hidden) return;
  const found = index.map(x => { let s = 9; x.hay.forEach((v, i) => { const r = v === q ? 0 : v.startsWith(q) ? 1 : v.includes(q) ? 2 : 9; s = Math.min(s, r + (i > 1 && r < 9 ? .5 : 0)); }); return [s, x]; }).filter(f => f[0] < 9).sort((a, b) => a[0] - b[0]).slice(0, 30);
  box.innerHTML = found.map(([, x]) => row(x.id, x.n, `${x.kind[0].toUpperCase()}${x.kind.slice(1)}${extra.has(x.id) ? '' : ', ' + x.id}`, '')).join('') || '<p style="margin:12px 0">Nothing matches. Try a tool, a group or an ID such as T1566.</p>';
}
$('q').addEventListener('input', search); $('q').addEventListener('focus', search);
$('q').addEventListener('keydown', e => { if (e.key === 'Enter') $('hits').querySelector('[data-go]')?.click(); if (e.key === 'Escape') $('hits').hidden = true; });

try { gl = startScene(); } catch (err) { console.error(err); $('view').hidden = true; }
for (const x of EXTRA) for (const [t, text] of Object.entries(x.why)) story.set(x.id + t, text);
setMatrix('e'); route();
addEventListener('DOMContentLoaded', () => {
  for (const x of window.EXAMPLES || []) { story.set(x[0] + x[1], x[2]); if (!told.has(x[1])) told.set(x[1], []); told.get(x[1]).push(x); }
  if (find(current) && !play) route();
});
}
