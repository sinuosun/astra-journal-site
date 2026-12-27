import * as THREE from 'three';

// The oculus is the vanishing point. Each group is painted onto the
// inner leaf of the vault, never camera-facing. Coordinates in radians.
const axis = Math.PI - .828;
export const cycles = [
  {title:'诗与天', art:'poets', angle:axis, people:'张衡、王勃与诗歌缪斯', width:1.86},
  {title:'弦与律', art:'muses', angle:axis-Math.PI/2, people:'执琴的音乐缪斯', width:.89, left:0},
  {title:'观与测', art:'observers', angle:axis-Math.PI, people:'希帕蒂娅、伽利略与哥白尼', width:1.86},
  {title:'规与度', art:'muses', angle:axis+Math.PI/2, people:'手持圆规的几何缪斯', width:.89, left:.5}
];

function point(a,p,r,y) {
  return new THREE.Vector3(r*Math.sin(p)*Math.sin(a),y+r*Math.cos(p),r*Math.sin(p)*Math.cos(a));
}

export function paintVault(group, textures, mats, radius, height, targets) {
  const gold = new THREE.MeshStandardMaterial({
    color:0xd6a665, metalness:.62, roughness:.39, emissive:0x996023, emissiveIntensity:.53
  });
  function fillet(path, thickness, mat=gold) {
    const curve = new THREE.CatmullRomCurve3(path);
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve,path.length*2,thickness,7,false),mat);
    group.add(mesh);
  }
  // Paired gilt ribs between the four painted fields. Branching at the
  // spring line leaves room for the trailing drapery and the open sky.
  for(const half of [0,Math.PI]) for(const sign of [-1,1]){
    const a=axis+half+sign*1.016;
    for(const k of [-1,0,1]){
      const path=[];
      for(let i=0;i<=36;i++){
        const t=i/36, p=.303+.951*t;
        const split=.015+.092*Math.pow(Math.abs(2*t-1),4);
        path.push(point(a+k*split,p,radius-(k===0?.07:.17),height));
      }
      fillet(path,k===0?.108:.032,k===0?mats.darkBronze:gold);
    }
  }
  for(const p of [.34,.366,1.209,1.235]){
    const ring=new THREE.Mesh(new THREE.TorusGeometry((radius-.19)*Math.sin(p),.04,7,144),gold);
    ring.rotation.x=Math.PI/2;
    ring.position.y=height+(radius-.19)*Math.cos(p);
    group.add(ring);
  }

  // A sunburst in low relief encircles the opening without covering it.
  for(let i=0;i<96;i++){
    const a=axis+i*Math.PI/48;
    const p=.355;
    const ray=new THREE.Mesh(new THREE.OctahedronGeometry(1),gold);
    ray.position.copy(point(a,p,radius-.31,height));
    ray.rotation.order='YXZ';
    ray.rotation.set(-p,a,0);
    ray.scale.set(i%4===0?.098:.056,.043,i%4===0?.42:i%2?.13:.24);
    group.add(ray);
  }
  for(const f of cycles){
    const map=textures[f.art];
    if(!map) continue;
    const geo=new THREE.PlaneGeometry(1,1,72,40);
    const {position,uv}=geo.attributes;
    const solo=f.left!==undefined;
    for(let i=0;i<uv.count;i++){
      const u=uv.getX(i), v=uv.getY(i), x=u-.5;
      // Ease the convergence near the apex so that faces retain their proportions.
      const p=(solo?.433:.378)+(1-v)*(solo?.713:.818);
      const a=f.angle-x*f.width*(1+.23*(v-.5));
      const pos=point(a,p,radius-.27,height);
      position.setXYZ(i,...pos.toArray());
      if(solo) uv.setX(i,f.left+.002+.496*u);
    }
    geo.computeVertexNormals();
    const paint=new THREE.MeshBasicMaterial({
      map, side:THREE.DoubleSide, alphaTest:.23, color:0xfff4e8, fog:false
    });
    // Soft top light, with the hem falling into the blue reflected by the glass.
    paint.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
        #include <map_fragment>
        diffuseColor.rgb*=mix(vec3(.45,.56,.77),vec3(1.08,1.02,.98),smoothstep(0.,.86,vMapUv.y));
      `);
    };
    const panel=new THREE.Mesh(geo,paint);
    panel.name=f.title;
    panel.userData.noBatch=true;
    panel.userData.hideInWhitebox=true;
    panel.userData.interactable={type:'fresco',index:cycles.indexOf(f)};
    targets.push(panel);
    group.add(panel);
  }
}

export function bindFrescoBook(){
  const dialog=document.querySelector('#fresco-book');
  const image=dialog.querySelector('img');
  const [close,prev,next]=dialog.querySelectorAll('button');
  const notes=[
    '张衡把天收进掌中，王勃却伸手越过了那道金环。\n「天高地迥，觉宇宙之无穷。」',
    '琴弦的长短决定音高。古人也曾设想，星辰的运行有自己的和声。',
    '希帕蒂娅手中的星盘、伽利略眼前的镜片、哥白尼膝上的书，在这片玻璃上相遇。',
    '她手中的圆规还没有落下。顺着两脚的开合望去，穹顶已经替她画完了这个圆。'
  ];
  let current=0;
  function show(i){
    current=(i+cycles.length)%cycles.length;
    const f=cycles[current];
    image.onerror=()=>{ if(image.src.endsWith('.webp')) image.src='./textures/'+f.art+'.png'; };
    image.src='./textures/'+f.art+'.webp';
    image.alt=f.people;
    image.className=f.left===undefined?'':f.left===0?'first':'second';
    dialog.querySelector('h2').textContent=['Ⅰ','Ⅱ','Ⅲ','Ⅳ'][current]+' · '+f.title;
    dialog.querySelector('#fresco-people').textContent=f.people;
    dialog.querySelector('#fresco-line').textContent=notes[current];
  }
  close.onclick=()=>dialog.close();
  dialog.addEventListener('click',e=>{ if(e.target===dialog) dialog.close(); });
  prev.onclick=()=>show(current-1);
  next.onclick=()=>show(current+1);
  dialog.onkeydown=e=>{
    e.stopPropagation();
    if(e.key==='ArrowLeft') prev.click();
    if(e.key==='ArrowRight') next.click();
  };
  const open=i=>{ show(i); dialog.showModal(); };
  document.querySelector('#btn-fresco').onclick=()=>open(0);
  return open;
}
