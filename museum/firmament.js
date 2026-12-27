import * as THREE from 'three';

// The Milky Way panorama, ESO/S. Brunier, eso0932a. Galactic plate carrée.
// The gallery's north axis is -Z. Place the bulge to the telescope's right.
export function createFirmament(map) {
  const center = new THREE.Vector3(.245,.315,-1).normalize();
  const across = new THREE.Vector3().crossVectors(center, new THREE.Vector3(0,1,0))
    .normalize().applyAxisAngle(center,.89);
  const pole = new THREE.Vector3().crossVectors(across, center);
  const material = new THREE.ShaderMaterial({
    side:THREE.BackSide, depthWrite:false, fog:false,
    uniforms:{
      plate:{value:map},
      guide:{value:1},
      basis:{value:new THREE.Matrix3().set(
        ...across.toArray(), ...pole.toArray(), ...center.toArray())}
    },
    vertexShader:`
      varying vec3 direction;
      varying vec3 worldRay;
      void main(){
        // Remove camera translation. Distant stars have no walking parallax.
        direction = position;
        worldRay = mat3(modelMatrix)*position;
        gl_Position = (projectionMatrix*vec4(mat3(viewMatrix)*worldRay,1.)).xyww;
      }
    `,
    fragmentShader:`
      uniform sampler2D plate;
      uniform float guide;
      uniform mat3 basis;
      varying vec3 direction;
      varying vec3 worldRay;
      void main(){
        vec3 g = basis*normalize(direction);
        vec2 st = .5 + vec2(atan(g.x,g.z)/6.2831853,asin(clamp(g.y,-1.,1.))/3.14159265);
        // Wrap the longitude derivative as well as the UV, avoiding a
        // smeared mip level at the anti-centre when looking back down the bridge.
        vec2 dx=dFdx(st), dy=dFdy(st);
        dx.x-=round(dx.x); dy.x-=round(dy.x);
        vec3 photo=textureGrad(plate,st,dx,dy).rgb;
        float l=dot(photo,vec3(.2126,.7152,.0722));
        vec3 sky=photo*mix(vec3(.50,.73,1.17),vec3(1.07,.97,.90),smoothstep(.024,.32,l));
        sky*=mix(.49,1.03,smoothstep(.0,.27,l));
        sky+=vec3(.0025,.005,.014);
        // Museum light axis, independent of the astronomical plate.
        vec3 beam=normalize(vec3(.196,1.,-.18));
        vec3 east=normalize(cross(beam,vec3(0.,0.,1.)));
        vec3 ray=normalize(worldRay);
        float d=length(ray-beam);
        vec2 a=abs(vec2(dot(ray,east),dot(ray,cross(beam,east))));
        float halo=.12/(1.+d*d*300.)+.45/(1.+d*d*5600.);
        float spike=exp(-min(a.x,a.y)*1000.-d*39.);
        sky+=guide*vec3(.55,.76,1.)*(halo+.74*spike+4.*exp(-d*d*33000.));
        gl_FragColor=vec4(sky,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
  const mesh=new THREE.Mesh(new THREE.SphereGeometry(1,40,24),material);
  mesh.frustumCulled=false;
  mesh.renderOrder=-100;
  mesh.userData.ignoreWhitebox=true;
  return mesh;
}
